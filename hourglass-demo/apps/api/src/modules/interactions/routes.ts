import { Router } from "express";
import { z } from "zod";
import { InteractionDraftStateSchema, InteractionSubmitRequestSchema, CAPABILITIES } from "@hourglass/contracts";
import { requireAuth, requireCsrf } from "../../core/auth.js";
import { requireCapability, requirePageAccess } from "../../core/policies.js";
import { prisma } from "../../core/prisma.js";
import { requestId } from "../../core/requestId.js";
import { now } from "../../core/clock.js";
import { AppError, conflict, forbidden, notFound } from "../../core/errors.js";
import { recordAudit } from "../../core/audit.js";

export const interactionsRouter = Router();

const CreateDraftSchema = z.object({ inboxItemId: z.string().uuid().optional() });

interactionsRouter.post(
  "/interaction-drafts",
  requireAuth,
  requireCsrf,
  requirePageAccess("04"),
  requireCapability(CAPABILITIES.INTERACTION_DRAFT_CREATE),
  async (req, res, next) => {
    try {
      const body = CreateDraftSchema.parse(req.body);
      const { tenantId, teamId, staffId } = req.auth!;
      const draft = await prisma.interactionDraft.create({
        data: {
          tenantId,
          ownerStaffId: staffId,
          teamId: teamId!,
          inboxItemId: body.inboxItemId ?? null,
          state: JSON.stringify({}),
        },
      });
      res.status(201).json({ data: { id: draft.id, state: {}, version: draft.version }, requestId: requestId(res) });
    } catch (err) {
      next(err);
    }
  }
);

async function loadOwnedDraft(req: import("express").Request, draftId: string) {
  const { tenantId, staffId, roleCode } = req.auth!;
  const draft = await prisma.interactionDraft.findFirst({ where: { id: draftId, tenantId } });
  if (!draft) throw notFound();
  const isOwner = draft.ownerStaffId === staffId;
  const isTeamLead = roleCode === "L";
  if (!isOwner && !isTeamLead) throw forbidden("Only the draft owner or a team lead may access this draft");
  return draft;
}

interactionsRouter.get("/interaction-drafts/:id", requireAuth, requirePageAccess("04"), async (req, res, next) => {
  try {
    const draft = await loadOwnedDraft(req, req.params.id);
    res.json({ data: { id: draft.id, state: JSON.parse(draft.state), version: draft.version }, requestId: requestId(res) });
  } catch (err) {
    next(err);
  }
});

interactionsRouter.patch(
  "/interaction-drafts/:id",
  requireAuth,
  requireCsrf,
  requirePageAccess("04"),
  requireCapability(CAPABILITIES.INTERACTION_DRAFT_EDIT),
  async (req, res, next) => {
    try {
      const partial = InteractionDraftStateSchema.parse(req.body.state ?? req.body);
      const draft = await loadOwnedDraft(req, req.params.id);
      const merged = { ...JSON.parse(draft.state), ...partial };
      const updated = await prisma.interactionDraft.update({
        where: { id: draft.id },
        data: { state: JSON.stringify(merged), version: { increment: 1 } },
      });
      res.json({ data: { id: updated.id, state: merged, version: updated.version }, requestId: requestId(res) });
    } catch (err) {
      next(err);
    }
  }
);

interactionsRouter.post(
  "/interaction-drafts/:id/submit",
  requireAuth,
  requireCsrf,
  requirePageAccess("04"),
  requireCapability(CAPABILITIES.INTERACTION_SUBMIT),
  async (req, res, next) => {
    try {
      const idempotencyKey = req.header("idempotency-key") ?? undefined;
      if (idempotencyKey) {
        const existingReceipt = await prisma.commandReceipt.findUnique({ where: { idempotencyKey } });
        if (existingReceipt && existingReceipt.resultRef) {
          const existingInteraction = await prisma.interaction.findUnique({ where: { id: existingReceipt.resultRef } });
          if (existingInteraction) {
            res.json({ data: { interactionId: existingInteraction.id, caseId: existingInteraction.caseId }, requestId: requestId(res) });
            return;
          }
        }
      }

      const body = InteractionSubmitRequestSchema.parse(req.body);
      const { tenantId, teamId, staffId } = req.auth!;
      const draft = await loadOwnedDraft(req, req.params.id);

      if (draft.version !== body.expectedVersion) {
        throw conflict("STALE_VERSION", "This draft was changed elsewhere. Reload and compare before resubmitting.");
      }
      if (draft.submittedInteractionId) {
        throw conflict("ALREADY_SUBMITTED", "This draft has already been submitted");
      }

      // Increment 1 scope: only the advice-only (INTERACTION_ONLY) path is implemented end-to-end.
      // LINK/CREATE are validated by the shared Zod contract but not yet wired to the
      // People/Case services -- see docs/build-status.md (deferred to increment 2).
      if (body.disposition !== "INTERACTION_ONLY") {
        throw new AppError(400, "NOT_YET_IMPLEMENTED", `Disposition ${body.disposition} is not implemented in this build yet (planned for increment 2).`);
      }

      const result = await prisma.$transaction(async (tx) => {
        const interaction = await tx.interaction.create({
          data: {
            tenantId,
            teamId: teamId!,
            handlerStaffId: staffId,
            channel: body.channel,
            direction: body.direction,
            receivedAt: new Date(body.receivedAt),
            enquiryType: body.enquiryType,
            domesticAbuse: body.domesticAbuse,
            anonymous: body.anonymous,
            summary: body.summary,
            advice: body.advice,
            disposition: body.disposition,
            personId: null,
            caseId: null,
          },
        });
        await tx.interactionDraft.update({
          where: { id: draft.id },
          data: { submittedInteractionId: interaction.id, version: { increment: 1 } },
        });
        if (draft.inboxItemId) {
          await tx.inboxItem.update({ where: { id: draft.inboxItemId }, data: { status: "LOGGED", version: { increment: 1 } } });
        }
        return interaction;
      });

      if (idempotencyKey) {
        await prisma.commandReceipt.create({
          data: {
            idempotencyKey,
            operation: "interaction.submit",
            requestFingerprint: JSON.stringify({ draftId: draft.id }),
            resultRef: result.id,
          },
        });
      }

      await recordAudit({ tenantId, actorStaffId: staffId, action: "interaction.submit", targetType: "Interaction", targetRef: result.id, result: "SUCCESS" });
      res.status(201).json({ data: { interactionId: result.id, caseId: result.caseId }, requestId: requestId(res) });
    } catch (err) {
      next(err);
    }
  }
);
