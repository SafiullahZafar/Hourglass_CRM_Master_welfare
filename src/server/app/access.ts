import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { can, type BusinessUser } from "../auth/session";
import type { Tx } from "../db";

export const OPEN_STAGES = ["ACTIVE", "CLOSURE_REQUESTED"];
const ASSESSOR_STAGES = ["ASSESSMENT", "REVIEW"];

/** Which cases this person may know about. Always combine it with the query. */
export function caseScope(user: BusinessUser): Prisma.CaseWhereInput {
  if (!can(user, "case.view")) return { id: { in: [] } };
  if (can(user, "case.view_all")) return {};
  // An assessor loses access once the assessment stage is over.
  return { OR: [{ ownerId: user.id }, { assessorId: user.id, stage: { in: ASSESSOR_STAGES } }] };
}

export function personScope(user: BusinessUser): Prisma.PersonWhereInput {
  if (!can(user, "person.view")) return { id: { in: [] } };
  if (can(user, "case.view_all")) return {};
  return { participants: { some: { case: caseScope(user) } } };
}

export function interactionScope(user: BusinessUser): Prisma.InteractionWhereInput {
  if (!can(user, "interaction.view")) return { id: { in: [] } };
  if (can(user, "case.view_all")) return {};
  return { OR: [{ handlerId: user.id }, { case: caseScope(user) }] };
}

export function taskScope(user: BusinessUser): Prisma.TaskWhereInput {
  return can(user, "task.team") ? {} : { ownerId: user.id };
}

export const findCase = (tx: Tx, user: BusinessUser, id: string) =>
  tx.case.findFirst({ where: { AND: [{ id }, caseScope(user)] } });

/** Full sensitive fields only for those allowed; everyone else never receives them. */
export const sensitiveFields = { gender: true, ethnicity: true, medical: true, careNeeds: true, nextOfKin: true, powerOfAttorney: true } as const;
export const basicPersonFields = {
  id: true, firstName: true, lastName: true, alias: true, organisation: true, dob: true, phone: true, email: true, town: true, nation: true,
  localAuthority: true, language: true, accessNeeds: true, contactSafety: true, safeChannel: true, safeWindow: true, voicemailAllowed: true,
  contactNote: true, createdAt: true,
} as const;

/** The case owner or a lead. Someone who is only assessing the case cannot manage it. */
export const canManage = (user: BusinessUser, c: { ownerId: string | null }) =>
  can(user, "case.edit") && (c.ownerId === user.id || can(user, "case.view_all"));

/** Employees whose role lets them take on casework. */
export const caseworkers: Prisma.UserWhereInput = { type: "EMPLOYEE", status: "ACTIVE", role: { permissions: { has: "case.edit" } } };
