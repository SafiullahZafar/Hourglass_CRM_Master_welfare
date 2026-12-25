"use server";

import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { FormState } from "@/lib/form-state";
import { CHANNELS, CONCERNS, DIRECTIONS, ENQUIRY_TYPES, NATIONS, PRIORITIES, SAFETY, YES_NO_UNKNOWN } from "@/lib/options";
import { can } from "../../auth/session";
import { findCase, personScope } from "../access";
import { nextReference, run, UserError } from "../action";
import { checked, choice, id, maybeChoice, maybeId, maybeText, maybeTime, text, time } from "../fields";
import { readCustomFields } from "../custom-fields";

export async function claimItem(_: FormState, form: FormData) {
  return run(form, { permission: "inbox.claim", schema: z.object({ id }), audit: "inbox.claim", target: "InboxItem" }, async ({ tx, user, data }) => {
    // One statement decides the winner when two people click at once.
    const { count } = await tx.inboxItem.updateMany({ where: { id: data.id, status: "NEW" }, data: { status: "CLAIMED", claimedById: user.id } });
    if (!count) throw new UserError("Another adviser has already claimed this enquiry.");
    return { message: "Claimed. It is now yours.", targetId: data.id };
  });
}

export async function releaseItem(_: FormState, form: FormData) {
  return run(form, { permission: "inbox.manage", schema: z.object({ id, reason: text(500) }), audit: "inbox.release", target: "InboxItem" }, async ({ tx, data }) => {
    const { count } = await tx.inboxItem.updateMany({ where: { id: data.id, status: "CLAIMED" }, data: { status: "NEW", claimedById: null, reason: data.reason } });
    if (!count) throw new UserError("This enquiry is no longer claimed.");
    return { message: "Released back to the inbox", targetId: data.id };
  });
}

export async function markDuplicate(_: FormState, form: FormData) {
  return run(form, { permission: "inbox.manage", schema: z.object({ id, originalId: id, reason: text(500) }), audit: "inbox.duplicate", target: "InboxItem" }, async ({ tx, data }) => {
    const original = data.originalId !== data.id && (await tx.inboxItem.findFirst({ where: { id: data.originalId, status: { not: "DUPLICATE" } } }));
    if (!original) throw new UserError("Choose a different original enquiry.");
    const { count } = await tx.inboxItem.updateMany({ where: { id: data.id, status: { in: ["NEW", "CLAIMED"] } }, data: { status: "DUPLICATE", duplicateOfId: original.id, reason: data.reason } });
    if (!count) throw new UserError("This enquiry has already been dealt with.");
    return { message: "Marked as a duplicate", targetId: data.id };
  });
}

const interactionSchema = z.object({
  submissionKey: id, inboxItemId: maybeId, channel: choice(CHANNELS), direction: choice(DIRECTIONS), receivedAt: time,
  remit: z.enum(["YES", "NO"], { error: "Choose yes or no" }), outsideRemitReason: maybeText(500), enquiryType: choice(ENQUIRY_TYPES), domesticAbuse: choice(YES_NO_UNKNOWN),
  who: z.enum(["ANONYMOUS", "EXISTING", "NEW"], { error: "Choose who this is about" }), personId: maybeId, firstName: maybeText(80), lastName: maybeText(80), phone: maybeText(40),
  contactSafety: maybeChoice(SAFETY), contactNote: maybeText(500),
  summary: text(2000), advice: maybeText(2000), nation: maybeChoice(NATIONS),
  outcome: z.enum(["INTERACTION_ONLY", "LINK", "CREATE"], { error: "Choose what happens next" }), caseId: maybeId, concernType: maybeChoice(CONCERNS), priority: maybeChoice(PRIORITIES),
  casework: checked, safeguarding: checked, callbackAt: maybeTime,
}).superRefine((v, ctx) => {
  const need = (ok: unknown, path: string, message: string) => { if (!ok) ctx.addIssue({ code: "custom", path: [path], message }); };
  need(v.receivedAt <= new Date(Date.now() + 300_000), "receivedAt", "This cannot be in the future");
  need(v.remit === "YES" || v.outsideRemitReason, "outsideRemitReason", "Say why this is outside the remit");
  need(v.who !== "EXISTING" || v.personId, "personId", "Choose the person");
  need(v.who !== "NEW" || (v.firstName && v.lastName), "lastName", "Enter a first and last name");
  need(v.outcome !== "LINK" || v.caseId, "caseId", "Choose the case");
  need(v.outcome !== "CREATE" || v.concernType, "concernType", "Choose the concern");
  need(v.outcome !== "CREATE" || v.priority, "priority", "Choose the priority");
  need(!v.callbackAt || v.callbackAt > new Date(), "callbackAt", "Choose a time in the future");
});

/** Saves the interaction and everything that follows from it together, or nothing at all. */
export async function logInteraction(_: FormState, form: FormData) {
  return run(form, { permission: "interaction.create", schema: interactionSchema, audit: "interaction.create", target: "Interaction" }, async ({ tx, user, data, businessId }) => {
    const done = await tx.interaction.findUnique({ where: { businessId_submissionKey: { businessId, submissionKey: data.submissionKey } } });
    const finish = (i: { id: string; caseId: string | null }) => ({
      targetId: i.id, redirectTo: i.caseId ? `/cases/${i.caseId}?saved=${data.outcome === "CREATE" ? "case" : "linked"}` : "/interactions?saved=interaction",
    });
    if (done) return finish(done);

    const intake = can(user, "case.view_all");
    if (!intake && data.outcome !== "LINK") throw new UserError("Choose one of your assigned cases.");
    if (!intake && data.who === "NEW") throw new UserError("Your role can only log contact with people on your cases.");

    let personId: string | null = null;
    let safety = "UNKNOWN";
    if (data.who === "EXISTING") {
      const person = await tx.person.findFirst({ where: { AND: [{ id: data.personId! }, personScope(user)] } });
      if (!person) throw new UserError("That person is not available to you.");
      personId = person.id;
      safety = person.contactSafety;
    } else if (data.who === "NEW") {
      safety = data.contactSafety ?? "UNKNOWN";
      const person = await tx.person.create({ data: { businessId, firstName: data.firstName!, lastName: data.lastName!, phone: data.phone, contactSafety: safety, contactNote: data.contactNote, nation: data.nation } });
      personId = person.id;
    }
    if (data.callbackAt && !["SAFE", "RESTRICTED"].includes(safety)) throw new UserError("A callback cannot be booked until it is recorded as safe to contact this person. Leave the callback empty and add a review task instead.");

    let caseId: string | null = null;
    if (data.outcome === "LINK") {
      const linked = await findCase(tx, user, data.caseId!);
      if (!linked) throw new UserError("That case is not available to you.");
      if (linked.stage === "CLOSED") throw new UserError("That case is closed. Create a new case instead.");
      await tx.case.update({ where: { id: linked.id }, data: { lastContactAt: data.receivedAt } });
      caseId = linked.id;
    } else if (data.outcome === "CREATE") {
      const previous = personId && (await tx.case.findFirst({ where: { participants: { some: { personId, role: "Victim-survivor" } } }, orderBy: { openedAt: "desc" } }));
      const created = await tx.case.create({
        data: {
          businessId, reference: await nextReference(tx, businessId, "HG"), concernType: data.concernType!, domesticAbuse: data.domesticAbuse, summary: data.summary, priority: data.priority!,
          stage: data.casework ? "WAITING" : "NEW", nation: data.nation, previousId: previous ? previous.id : null, lastContactAt: data.receivedAt,
        },
      });
      caseId = created.id;
      if (personId) await tx.caseParticipant.create({ data: { businessId, caseId, personId, role: "Victim-survivor" } });
      if (data.casework) await tx.referral.create({ data: { businessId, caseId, type: "INTERNAL", status: "WAITING", priority: data.priority!, reason: "Casework requested at intake" } });
    }
    if (data.safeguarding) {
      if (!caseId) throw new UserError("Link or create a case to record an adult safeguarding referral.");
      await tx.referral.create({ data: { businessId, caseId, type: "ADULT_SAFEGUARDING", status: "SENT", priority: data.priority ?? "RED", reason: "Adult safeguarding concern recorded at intake", dueAt: new Date(Date.now() + 5 * 86_400_000) } });
    }

    const saved = await tx.interaction.create({
      data: {
        businessId, submissionKey: data.submissionKey, channel: data.channel, direction: data.direction, receivedAt: data.receivedAt, withinRemit: data.remit === "YES",
        outsideRemitReason: data.remit === "NO" ? data.outsideRemitReason : null, enquiryType: data.enquiryType, domesticAbuse: data.domesticAbuse, anonymous: data.who === "ANONYMOUS",
        summary: data.summary, advice: data.advice, nation: data.nation, personId, caseId, handlerId: user.id, inboxItemId: data.inboxItemId, custom: await readCustomFields(tx, form),
      },
    });
    if (data.callbackAt) await tx.task.create({ data: { businessId, title: "Call back at the agreed time", type: "Callback", caseId, personId, ownerId: user.id, dueAt: data.callbackAt, priority: data.priority ?? "AMBER" } });
    if (data.inboxItemId) {
      const { count } = await tx.inboxItem.updateMany({ where: { id: data.inboxItemId, status: "CLAIMED", claimedById: user.id }, data: { status: "LOGGED" } });
      if (!count) throw new UserError("Claim this enquiry before logging it.");
    }
    return finish(saved);
  });
}

export async function linkInteraction(_: FormState, form: FormData) {
  return run(form, { permission: "interaction.create", schema: z.object({ id, caseId: id }), audit: "interaction.link", target: "Interaction" }, async ({ tx, user, data }) => {
    if (!can(user, "case.view_all")) throw new UserError("Your role cannot link interactions.");
    if (!(await findCase(tx, user, data.caseId))) throw new UserError("That case is not available to you.");
    const { count } = await tx.interaction.updateMany({ where: { id: data.id, caseId: null }, data: { caseId: data.caseId } });
    if (!count) throw new UserError("Someone has already linked this interaction.");
    return { message: "Linked. The original time has not changed.", targetId: data.id };
  });
}

export async function simulateCall(_: FormState, form: FormData) {
  return run(form, { permission: "inbox.manage", schema: z.object({}), audit: "inbox.simulate", target: "InboxItem" }, async ({ tx, businessId }) => {
    const item = await tx.inboxItem.create({
      data: { businessId, externalKey: `call-${randomUUID()}`, channel: "Telephone", sender: "Sample caller", subject: "Simulated incoming call", summary: "This is a practice call. Claim it and log what was said.", priority: "AMBER", receivedAt: new Date() },
    });
    return { message: "Practice call added", targetId: item.id };
  });
}
