import { Router } from "express";
import { z } from "zod";
import { InboxDuplicateRequestSchema, CAPABILITIES } from "@hourglass/contracts";
import { requireAuth, requireCsrf } from "../../core/auth.js";
import { requireCapability, requirePageAccess } from "../../core/policies.js";
import { prisma } from "../../core/prisma.js";
import { requestId } from "../../core/requestId.js";
import { now } from "../../core/clock.js";
import { conflict, notFound } from "../../core/errors.js";
import { recordAudit } from "../../core/audit.js";

export const inboxRouter = Router();

inboxRouter.get("/inbox", requireAuth, requirePageAccess("03"), async (req, res, next) => {
  try {
    const { tenantId, teamId } = req.auth!;
    const items = await prisma.inboxItem.findMany({
      where: { tenantId, teamId: teamId ?? undefined },
      orderBy: [{ priority: "asc" }, { receivedAt: "asc" }],
      include: { claimedBy: { select: { displayName: true } } },
    });
    res.json({
      data: {
        items: items.map((i) => ({
          id: i.id,
          receivedAt: i.receivedAt,
          channel: i.channel,
          direction: i.direction,
          summary: i.summary,
          status: i.status,
          priority: i.priority,
          claimedByDisplayName: i.claimedBy?.displayName ?? null,
          version: i.version,
        })),
        page: 1,
        pageSize: items.length,
        total: items.length,
        sort: "priority,receivedAt",
      },
      requestId: requestId(res),
    });
  } catch (err) {
    next(err);
  }
});

inboxRouter.get("/inbox/:id", requireAuth, requirePageAccess("03"), async (req, res, next) => {
  try {
    const { tenantId, teamId } = req.auth!;
    const item = await prisma.inboxItem.findFirst({ where: { id: req.params.id, tenantId, teamId: teamId ?? undefined } });
    if (!item) {
      next(notFound());
      return;
    }
    res.json({ data: item, requestId: requestId(res) });
  } catch (err) {
    next(err);
  }
});

inboxRouter.post("/inbox/:id/claim", requireAuth, requireCsrf, requirePageAccess("03"), requireCapability(CAPABILITIES.INBOX_CLAIM), async (req, res, next) => {
  try {
    const { tenantId, teamId, staffId } = req.auth!;
    const result = await prisma.$transaction(async (tx) => {
      const item = await tx.inboxItem.findFirst({ where: { id: req.params.id, tenantId, teamId: teamId ?? undefined } });
      if (!item) throw notFound();
      if (item.status !== "NEW") {
        throw conflict("ALREADY_CLAIMED", "Another adviser claimed this item");
      }
      return tx.inboxItem.update({
        where: { id: item.id },
        data: { status: "CLAIMED", claimedByStaffId: staffId, claimedAt: now(), version: { increment: 1 } },
      });
    });
    await recordAudit({ tenantId, actorStaffId: staffId, action: "inbox.claim", targetType: "InboxItem", targetRef: result.id, result: "SUCCESS" });
    res.json({ data: result, requestId: requestId(res) });
  } catch (err) {
    next(err);
  }
});

inboxRouter.post("/inbox/:id/release", requireAuth, requireCsrf, requirePageAccess("03"), requireCapability(CAPABILITIES.INBOX_RELEASE), async (req, res, next) => {
  try {
    const { reason } = z.object({ reason: z.string().min(1).max(500) }).parse(req.body);
    const { tenantId, teamId, staffId } = req.auth!;
    const item = await prisma.inboxItem.findFirst({ where: { id: req.params.id, tenantId, teamId: teamId ?? undefined } });
    if (!item) {
      next(notFound());
      return;
    }
    const updated = await prisma.inboxItem.update({
      where: { id: item.id },
      data: { status: "NEW", claimedByStaffId: null, claimedAt: null, version: { increment: 1 } },
    });
    await recordAudit({ tenantId, actorStaffId: staffId, action: "inbox.release", targetType: "InboxItem", targetRef: item.id, result: "SUCCESS", reasonCategory: reason });
    res.json({ data: updated, requestId: requestId(res) });
  } catch (err) {
    next(err);
  }
});

inboxRouter.post("/inbox/:id/duplicate", requireAuth, requireCsrf, requirePageAccess("03"), requireCapability(CAPABILITIES.INBOX_MARK_DUPLICATE), async (req, res, next) => {
  try {
    const body = InboxDuplicateRequestSchema.parse(req.body);
    const { tenantId, teamId, staffId } = req.auth!;
    const [item, original] = await Promise.all([
      prisma.inboxItem.findFirst({ where: { id: req.params.id, tenantId, teamId: teamId ?? undefined } }),
      prisma.inboxItem.findFirst({ where: { id: body.originalInboxItemId, tenantId, teamId: teamId ?? undefined } }),
    ]);
    if (!item || !original) {
      next(notFound());
      return;
    }
    const updated = await prisma.inboxItem.update({
      where: { id: item.id },
      data: { status: "DUPLICATE", duplicateOfId: original.id, duplicateReason: body.reason, version: { increment: 1 } },
    });
    await recordAudit({ tenantId, actorStaffId: staffId, action: "inbox.markDuplicate", targetType: "InboxItem", targetRef: item.id, result: "SUCCESS", reasonCategory: body.reason });
    res.json({ data: updated, requestId: requestId(res) });
  } catch (err) {
    next(err);
  }
});

const InboundSimSchema = z.object({ fixtureKey: z.string().min(1) });

inboxRouter.post("/simulations/inbound", requireAuth, requireCsrf, requirePageAccess("03"), async (req, res, next) => {
  try {
    const { fixtureKey } = InboundSimSchema.parse(req.body);
    const { tenantId, teamId } = req.auth!;
    const providerEventKey = `sim:${fixtureKey}`;
    const existing = await prisma.inboxItem.findUnique({ where: { providerEventKey } });
    if (existing) {
      res.json({ data: existing, requestId: requestId(res) });
      return;
    }
    const created = await prisma.inboxItem.create({
      data: {
        tenantId,
        teamId: teamId!,
        providerEventKey,
        channel: "PHONE",
        direction: "INBOUND",
        receivedAt: now(),
        summary: `Simulated Circle Cloud call (${fixtureKey})`,
        status: "NEW",
        priority: "AMBER",
      },
    });
    res.status(201).json({ data: created, requestId: requestId(res) });
  } catch (err) {
    next(err);
  }
});
