"use server";

import { z } from "zod";
import type { FormState } from "@/lib/form-state";
import { NATIONS, SAFETY } from "@/lib/options";
import { can, type BusinessUser } from "../../auth/session";
import type { Tx } from "../../db";
import { personScope } from "../access";
import { run, UserError } from "../action";
import { checked, choice, id, maybeChoice, maybeDay, maybeText, text } from "../fields";

const identity = {
  firstName: text(80), lastName: text(80), alias: maybeText(80), organisation: maybeText(120),
  dob: maybeDay.refine((d) => !d || (d < new Date() && d > new Date("1900-01-01")), "Enter a real date of birth"),
  phone: maybeText(40), email: maybeText(200), town: maybeText(80), nation: maybeChoice(NATIONS), localAuthority: maybeText(120), language: maybeText(60), accessNeeds: maybeText(500),
};
const contact = { contactSafety: choice(SAFETY), safeChannel: maybeText(60), safeWindow: maybeText(120), voicemailAllowed: checked, contactNote: maybeText(500) };

const findPerson = async (tx: Tx, user: BusinessUser, personId: string) =>
  (await tx.person.findFirst({ where: { AND: [{ id: personId }, personScope(user)] }, select: { id: true } })) ?? Promise.reject(new UserError("That person is not available to you."));

export async function addPerson(_: FormState, form: FormData) {
  return run(form, { permission: "person.edit", schema: z.object({ ...identity, ...contact }), audit: "person.create", target: "Person" }, async ({ tx, user, data, businessId }) => {
    if (!can(user, "case.view_all")) throw new UserError("New people are added by the helpline or a lead.");
    const person = await tx.person.create({ data: { ...data, language: data.language ?? "English", businessId } });
    return { redirectTo: `/people/${person.id}`, targetId: person.id };
  });
}

export async function updateIdentity(_: FormState, form: FormData) {
  return run(form, { permission: "person.edit", schema: z.object({ id, ...identity }), audit: "person.update", target: "Person" }, async ({ tx, user, data: { id: personId, ...data } }) => {
    await findPerson(tx, user, personId);
    await tx.person.update({ where: { id: personId }, data: { ...data, language: data.language ?? "English" } });
    return { message: "Details saved", targetId: personId };
  });
}

export async function updateContact(_: FormState, form: FormData) {
  return run(form, { permission: "person.edit", schema: z.object({ id, ...contact }), audit: "person.contact_safety", target: "Person" }, async ({ tx, user, data: { id: personId, ...data } }) => {
    await findPerson(tx, user, personId);
    await tx.person.update({ where: { id: personId }, data });
    return { message: "Contact safety saved", targetId: personId };
  });
}

export async function updateSensitive(_: FormState, form: FormData) {
  const schema = z.object({ id, gender: maybeText(60), ethnicity: maybeText(80), medical: maybeText(1000), careNeeds: maybeText(1000), nextOfKin: maybeText(300), powerOfAttorney: maybeText(300) });
  return run(form, { permission: "person.sensitive", schema, audit: "person.sensitive_update", target: "Person" }, async ({ tx, user, data: { id: personId, ...data } }) => {
    await findPerson(tx, user, personId);
    await tx.person.update({ where: { id: personId }, data });
    return { message: "Details saved", targetId: personId };
  });
}

export async function addConsent(_: FormState, form: FormData) {
  const schema = z.object({ id, purpose: text(120), status: z.enum(["GIVEN", "DECLINED", "WITHDRAWN"], { error: "Choose one" }), note: maybeText(500) });
  return run(form, { permission: "person.edit", schema, audit: "person.consent", target: "Person" }, async ({ tx, user, data, businessId }) => {
    await findPerson(tx, user, data.id);
    await tx.consentEvent.create({ data: { businessId, personId: data.id, purpose: data.purpose, status: data.status, note: data.note, recordedBy: user.name } });
    return { message: "Consent recorded", targetId: data.id };
  });
}

export async function addRelationship(_: FormState, form: FormData) {
  return run(form, { permission: "person.edit", schema: z.object({ id, otherId: id, type: text(80) }), audit: "person.relationship", target: "Person" }, async ({ tx, user, data, businessId }) => {
    if (data.id === data.otherId) throw new UserError("Choose a different person.");
    await findPerson(tx, user, data.id);
    await findPerson(tx, user, data.otherId);
    await tx.relationship.create({ data: { businessId, fromId: data.id, toId: data.otherId, type: data.type } });
    return { message: "Relationship added", targetId: data.id };
  });
}
