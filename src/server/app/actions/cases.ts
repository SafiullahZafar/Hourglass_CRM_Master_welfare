"use server";

import { z } from "zod";
import type { FormState } from "@/lib/form-state";
import { INDICATORS, PARTICIPANT_ROLES, PRIORITIES, REFERRAL_STATUSES, REFERRAL_TYPES, RISKS } from "@/lib/options";
import { can, type BusinessUser } from "../../auth/session";
import type { Tx } from "../../db";
import { canManage, caseworkers, findCase, OPEN_STAGES, personScope } from "../access";
import { run, UserError } from "../action";
import { checked, choice, day, id, list, maybeId, maybeText, text, whole } from "../fields";

async function loadCase(tx: Tx, user: BusinessUser, caseId: string) {
  // Lock the case so two people cannot move it to different stages at once.
  await tx.$queryRaw`SELECT 1 FROM "Case" WHERE "id" = ${caseId}::uuid FOR UPDATE`;
  const found = await findCase(tx, user, caseId);
  if (!found) throw new UserError("That case is not available to you.");
  return found;
}
async function loadManaged(tx: Tx, user: BusinessUser, caseId: string) {
  const found = await loadCase(tx, user, caseId);
  if (!canManage(user, found)) throw new UserError("Only the case owner or a lead can do this.");
  if (found.stage === "CLOSED") throw new UserError("This case is closed.");
  return found;
}
/** Locks the officer first, so two assignments at the same moment cannot both take the last place. */
async function takePlace(tx: Tx, officerId: string) {
  await tx.$queryRaw`SELECT 1 FROM "User" WHERE "id" = ${officerId}::uuid FOR UPDATE`;
  const officer = await tx.user.findFirst({ where: { AND: [{ id: officerId }, caseworkers] } });
  if (!officer) throw new UserError("Choose an active caseworker.");
  const open = await tx.case.count({ where: { ownerId: officerId, stage: { in: OPEN_STAGES } } });
  if (open >= officer.capacity) throw new UserError(`${officer.name} already has ${open} of ${officer.capacity} cases. Choose someone with space.`);
  return officer;
}
const setQueue = (tx: Tx, caseId: string, status: string) => tx.referral.updateMany({ where: { caseId, type: "INTERNAL", status: { notIn: ["DONE", "DECLINED"] } }, data: { status } });

export async function addNote(_: FormState, form: FormData) {
  return run(form, { permission: "case.edit", schema: z.object({ caseId: id, body: text(5000), restricted: checked }), audit: "case.note", target: "Case" }, async ({ tx, user, data, businessId }) => {
    await loadManaged(tx, user, data.caseId);
    if (data.restricted && !can(user, "note.restricted")) throw new UserError("Your role cannot write restricted notes.");
    await tx.note.create({ data: { ...data, businessId, authorId: user.id } });
    return { message: "Note added", targetId: data.caseId };
  });
}

export async function addParticipant(_: FormState, form: FormData) {
  return run(form, { permission: "case.edit", schema: z.object({ caseId: id, personId: id, role: choice(PARTICIPANT_ROLES) }), audit: "case.participant", target: "Case" }, async ({ tx, user, data, businessId }) => {
    await loadManaged(tx, user, data.caseId);
    if (!(await tx.person.findFirst({ where: { AND: [{ id: data.personId }, personScope(user)] } }))) throw new UserError("That person is not available to you.");
    await tx.caseParticipant.create({ data: { ...data, businessId } });
    return { message: "Person added to the case", targetId: data.caseId };
  });
}

export async function submitAssessment(_: FormState, form: FormData) {
  const schema = z.object({
    caseId: id, indicators: list(INDICATORS), dashScore: whole(0, 27).optional(), riskLevel: choice(RISKS), priority: choice(PRIORITIES), rationale: text(2000),
    safetyPlan: maybeText(2000), crimeReference: maybeText(60), reviewDate: day.refine((d) => d > new Date(), "Choose a future date"),
  });
  return run(form, { permission: "assessment.submit", schema, audit: "assessment.submit", target: "Case" }, async ({ tx, user, data, businessId }) => {
    const found = await loadCase(tx, user, data.caseId);
    if (found.assessorId !== user.id && !canManage(user, found)) throw new UserError("Only the assigned assessor can do this.");
    if (["CLOSED", "CLOSURE_REQUESTED"].includes(found.stage)) throw new UserError("This case is being closed.");
    const last = await tx.assessment.findFirst({ where: { caseId: data.caseId }, orderBy: { version: "desc" } });
    if (last?.status === "SUBMITTED") throw new UserError("An assessment is already waiting for review.");
    await tx.assessment.create({ data: { ...data, businessId, assessorId: user.id, version: (last?.version ?? 0) + 1 } });
    if (found.stage !== "ACTIVE") {
      await tx.case.update({ where: { id: found.id }, data: { stage: "REVIEW", assessorId: found.assessorId ?? user.id } });
      await setQueue(tx, found.id, "REVIEW");
    }
    return { message: "Assessment sent for review", targetId: found.id };
  });
}

export async function reviewAssessment(_: FormState, form: FormData) {
  const schema = z.object({ id, decision: z.enum(["APPROVED", "RETURNED"], { error: "Choose a decision" }), reviewNote: maybeText(1000) })
    .refine((v) => v.decision === "APPROVED" || v.reviewNote, { path: ["reviewNote"], message: "Say what needs to change" });
  return run(form, { permission: "assessment.review", schema, audit: "assessment.review", target: "Assessment" }, async ({ tx, user, data }) => {
    const item = await tx.assessment.findUnique({ where: { id: data.id } });
    if (!item) throw new UserError("That assessment is not available to you.");
    const found = await loadCase(tx, user, item.caseId);
    if (item.assessorId === user.id) throw new UserError("Someone else must review your assessment.");
    const { count } = await tx.assessment.updateMany({ where: { id: item.id, status: "SUBMITTED" }, data: { status: data.decision, reviewNote: data.reviewNote, reviewerId: user.id, reviewedAt: new Date() } });
    if (!count) throw new UserError("This assessment has already been reviewed.");
    const approved = data.decision === "APPROVED";
    const next = found.stage === "ACTIVE" ? "ACTIVE" : approved ? "READY" : "ASSESSMENT";
    await tx.case.update({ where: { id: found.id }, data: { stage: next, ...(approved ? { riskLevel: item.riskLevel, priority: item.priority } : {}) } });
    if (next !== "ACTIVE") await setQueue(tx, found.id, next);
    return { message: approved ? "Assessment approved" : "Returned to the assessor", targetId: item.id };
  });
}

export async function allocateAssessor(_: FormState, form: FormData) {
  return run(form, { permission: "referral.allocate", schema: z.object({ caseId: id, officerId: id }), audit: "case.allocate_assessor", target: "Case" }, async ({ tx, user, data }) => {
    const found = await loadCase(tx, user, data.caseId);
    if (!["NEW", "WAITING", "ASSESSMENT"].includes(found.stage)) throw new UserError("This case has moved past allocation. Refresh the page.");
    const officer = await tx.user.findFirst({ where: { AND: [{ id: data.officerId }, caseworkers] } });
    if (!officer) throw new UserError("Choose an active caseworker.");
    await tx.case.update({ where: { id: found.id }, data: { stage: "ASSESSMENT", assessorId: officer.id } });
    await setQueue(tx, found.id, "ASSESSMENT");
    return { message: `Assessment given to ${officer.name}`, targetId: found.id };
  });
}

export async function assignOwner(_: FormState, form: FormData) {
  return run(form, { permission: "referral.allocate", schema: z.object({ caseId: id, officerId: id }), audit: "case.assign", target: "Case" }, async ({ tx, user, data }) => {
    const found = await loadCase(tx, user, data.caseId);
    if (found.stage !== "READY") throw new UserError("The assessment must be approved before the case is assigned.");
    const officer = await takePlace(tx, data.officerId);
    await tx.case.update({ where: { id: found.id }, data: { stage: "ACTIVE", ownerId: officer.id, assessorId: null } });
    await tx.referral.updateMany({ where: { caseId: found.id, type: "INTERNAL", status: "READY" }, data: { status: "DONE", assignedAt: new Date() } });
    return { message: `Assigned to ${officer.name}`, targetId: found.id };
  });
}

export async function transferCase(_: FormState, form: FormData) {
  return run(form, { permission: "referral.allocate", schema: z.object({ caseId: id, officerId: id, reason: text(500) }), audit: "case.transfer", target: "Case" }, async ({ tx, user, data, businessId }) => {
    const found = await loadCase(tx, user, data.caseId);
    if (!OPEN_STAGES.includes(found.stage) || !found.ownerId) throw new UserError("Only active cases can be moved.");
    if (found.ownerId === data.officerId) throw new UserError("This person already has the case.");
    const officer = await takePlace(tx, data.officerId);
    await tx.case.update({ where: { id: found.id }, data: { ownerId: officer.id } });
    await tx.task.updateMany({ where: { caseId: found.id, ownerId: found.ownerId, status: "OPEN" }, data: { ownerId: officer.id } });
    await tx.note.create({ data: { businessId, caseId: found.id, authorId: user.id, body: `Case moved to ${officer.name}. Reason: ${data.reason}` } });
    return { message: `Moved to ${officer.name} with its open tasks`, targetId: found.id };
  });
}

export async function addReferral(_: FormState, form: FormData) {
  return run(form, { permission: "referral.create", schema: z.object({ caseId: id, type: choice(REFERRAL_TYPES), agencyId: maybeId, priority: choice(PRIORITIES), reason: text(1000), dueAt: day }), audit: "referral.create", target: "Case" }, async ({ tx, user, data, businessId }) => {
    const found = await loadCase(tx, user, data.caseId);
    if (found.stage === "CLOSED") throw new UserError("This case is closed.");
    if (data.agencyId && !(await tx.agency.findFirst({ where: { id: data.agencyId, active: true } }))) throw new UserError("That agency is no longer active.");
    await tx.referral.create({ data: { ...data, businessId, status: "SENT" } });
    return { message: "Referral recorded. Nothing was sent.", targetId: found.id };
  });
}

export async function requestCasework(_: FormState, form: FormData) {
  return run(form, { permission: "referral.create", schema: z.object({ caseId: id, reason: text(1000) }), audit: "case.request_casework", target: "Case" }, async ({ tx, user, data, businessId }) => {
    const found = await loadCase(tx, user, data.caseId);
    if (found.stage !== "NEW") throw new UserError("Casework has already been requested.");
    await tx.case.update({ where: { id: found.id }, data: { stage: "WAITING" } });
    await tx.referral.create({ data: { businessId, caseId: found.id, type: "INTERNAL", status: "WAITING", priority: found.priority, reason: data.reason } });
    return { message: "Added to the waiting list", targetId: found.id };
  });
}

export async function updateReferral(_: FormState, form: FormData) {
  return run(form, { permission: "referral.create", schema: z.object({ id, status: choice(REFERRAL_STATUSES), outcome: maybeText(1000) }), audit: "referral.update", target: "Referral" }, async ({ tx, user, data }) => {
    const item = await tx.referral.findFirst({ where: { id: data.id, type: { not: "INTERNAL" } } });
    if (!item || !(await findCase(tx, user, item.caseId))) throw new UserError("That referral is not available to you.");
    await tx.referral.update({ where: { id: item.id }, data: { status: data.status, outcome: data.outcome } });
    return { message: "Referral updated", targetId: item.id };
  });
}

export async function saveOutcome(_: FormState, form: FormData) {
  const schema = z.object({ caseId: id, phase: z.enum(["INITIAL", "FINAL"]), safety: whole(1, 5), confidence: whole(1, 5), support: whole(1, 5) });
  return run(form, { permission: "case.edit", schema, audit: "case.outcome", target: "Case" }, async ({ tx, user, data, businessId }) => {
    await loadManaged(tx, user, data.caseId);
    const { caseId, phase, ...answers } = data;
    await tx.outcome.upsert({ where: { businessId_caseId_phase: { businessId, caseId, phase } }, create: { ...data, businessId }, update: answers });
    return { message: "Answers saved", targetId: caseId };
  });
}

export async function requestClosure(_: FormState, form: FormData) {
  return run(form, { permission: "case.edit", schema: z.object({ caseId: id, closureNote: text(1000) }), audit: "case.request_closure", target: "Case" }, async ({ tx, user, data }) => {
    const found = await loadManaged(tx, user, data.caseId);
    if (found.stage !== "ACTIVE") throw new UserError("Only active cases can be closed.");
    const open = await tx.task.count({ where: { caseId: found.id, status: "OPEN" } });
    if (open) throw new UserError(`Finish or cancel the ${open} open task${open === 1 ? "" : "s"} first.`);
    await tx.case.update({ where: { id: found.id }, data: { stage: "CLOSURE_REQUESTED", closureNote: data.closureNote } });
    return { message: "Closure sent to a lead for review", targetId: found.id };
  });
}

export async function reviewClosure(_: FormState, form: FormData) {
  const schema = z.object({ caseId: id, decision: z.enum(["APPROVE", "RETURN"], { error: "Choose a decision" }), note: maybeText(1000) })
    .refine((v) => v.decision === "APPROVE" || v.note, { path: ["note"], message: "Say what still needs doing" });
  return run(form, { permission: "case.close", schema, audit: "case.close", target: "Case" }, async ({ tx, user, data, businessId }) => {
    const found = await loadCase(tx, user, data.caseId);
    if (found.stage !== "CLOSURE_REQUESTED") throw new UserError("This closure has already been reviewed.");
    if (found.ownerId === user.id) throw new UserError("Someone else must approve closing your case.");
    if (data.note) await tx.note.create({ data: { businessId, caseId: found.id, authorId: user.id, body: `Closure review: ${data.note}` } });
    if (data.decision === "RETURN") {
      await tx.case.update({ where: { id: found.id }, data: { stage: "ACTIVE" } });
      return { message: "Returned to the case owner", targetId: found.id };
    }
    await tx.case.update({ where: { id: found.id }, data: { stage: "CLOSED", closedAt: new Date() } });
    const waiting = await tx.referral.count({ where: { caseId: found.id, type: { not: "INTERNAL" }, status: { in: ["SENT", "ACKNOWLEDGED"] } } });
    if (waiting) await tx.task.create({ data: { businessId, title: "Follow up the open external referral", type: "Referral check", caseId: found.id, ownerId: user.id, dueAt: new Date(Date.now() + 7 * 86_400_000), priority: "RED" } });
    return { message: waiting ? "Case closed. A follow-up task was added for the open referral." : "Case closed", targetId: found.id };
  });
}
