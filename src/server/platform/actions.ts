"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import type { FormState } from "@/lib/form-state";
import { ROLE_TEMPLATES } from "@/lib/permissions";
import { email, id, maybeId, text } from "../app/fields";
import { writeAudit } from "../audit";
import { hashPassword, newPasswordSchema } from "../auth/password";
import { requireSuperAdmin } from "../auth/session";
import { withSystem, type Tx } from "../db";
import { getRequestInfo } from "../request";
import { loadView } from "./view";

type Result = { message: string; businessId: string; targetId: string };

async function runAsSuperAdmin<S extends z.ZodType>(form: FormData, schema: S, action: `${string}.${string}`, work: (tx: Tx, data: z.output<S>) => Promise<Result | null>): Promise<FormState> {
  const user = await requireSuperAdmin();
  const parsed = schema.safeParse(Object.fromEntries([...form].filter(([, v]) => v !== "")));
  if (!parsed.success) return { error: "Check the highlighted fields.", fields: Object.fromEntries(parsed.error.issues.map((i) => [i.path.join("."), i.message])) };
  const request = await getRequestInfo();
  try {
    const done = await withSystem(async (tx) => {
      const result = await work(tx, parsed.data);
      if (result) await writeAudit(tx, request, { businessId: result.businessId, userId: user.id, action, targetId: result.targetId, result: "SUCCESS" });
      return result;
    });
    if (!done) return { error: "That business no longer exists." };
    revalidatePath("/super-admin", "layout");
    return { ok: Date.now(), message: done.message };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return { error: "That email address already has an account." };
    throw error;
  }
}
/** Demo workspaces cannot be managed here. */
const realBusiness = (tx: Tx, businessId: string) => tx.business.findFirst({ where: { id: businessId, kind: "REAL" } });
const owner = { ownerName: text(120), email, password: newPasswordSchema };

export async function createBusiness(_: FormState, form: FormData) {
  return runAsSuperAdmin(form, z.object({ name: text(120), ...owner }), "business.create", async (tx, data) => {
    const created = await tx.business.create({
      data: {
        name: data.name,
        roles: { create: ROLE_TEMPLATES.map(({ code, name, description, permissions }) => ({ code, name, description, permissions })) },
        users: { create: { type: "OWNER", name: data.ownerName, email: data.email, passwordHash: await hashPassword(data.password) } },
      },
    });
    return { message: `${data.name} created`, businessId: created.id, targetId: created.id };
  });
}

export async function renameBusiness(_: FormState, form: FormData) {
  return runAsSuperAdmin(form, z.object({ id, name: text(120) }), "business.update", async (tx, data) => {
    if (!(await realBusiness(tx, data.id))) return null;
    await tx.business.update({ where: { id: data.id }, data: { name: data.name } });
    return { message: "Business saved", businessId: data.id, targetId: data.id };
  });
}

export async function setBusinessStatus(_: FormState, form: FormData) {
  return runAsSuperAdmin(form, z.object({ id, status: z.enum(["ACTIVE", "BLOCKED"]) }), "business.status", async (tx, data) => {
    if (!(await realBusiness(tx, data.id))) return null;
    await tx.business.update({ where: { id: data.id }, data: { status: data.status } });
    if (data.status === "BLOCKED") await tx.session.deleteMany({ where: { user: { businessId: data.id } } });
    return { message: data.status === "BLOCKED" ? "Blocked. Everyone there is signed out." : "Business is active again", businessId: data.id, targetId: data.id };
  });
}

export async function addOwner(_: FormState, form: FormData) {
  return runAsSuperAdmin(form, z.object({ id, ...owner }), "owner.create", async (tx, data) => {
    if (!(await realBusiness(tx, data.id))) return null;
    const created = await tx.user.create({ data: { businessId: data.id, type: "OWNER", name: data.ownerName, email: data.email, passwordHash: await hashPassword(data.password) } });
    return { message: `${data.ownerName} added as an owner`, businessId: data.id, targetId: created.id };
  });
}

export async function setOwnerStatus(_: FormState, form: FormData) {
  return runAsSuperAdmin(form, z.object({ id, status: z.enum(["ACTIVE", "BLOCKED"]) }), "owner.status", async (tx, data) => {
    const found = await tx.user.findFirst({ where: { id: data.id, type: "OWNER", business: { kind: "REAL" } } });
    if (!found) return null;
    await tx.user.update({ where: { id: found.id }, data: { status: data.status } });
    if (data.status === "BLOCKED") await tx.session.deleteMany({ where: { userId: found.id } });
    return { message: data.status === "BLOCKED" ? "Owner blocked and signed out" : "Owner is active again", businessId: found.businessId!, targetId: found.id };
  });
}

/** Opens a business or demo to look at, as its owner or as one of its roles. Nothing can be changed while viewing. */
export async function openBusiness(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireSuperAdmin();
  const parsed = z.object({ id, roleId: maybeId }).safeParse({ id: form.get("id"), roleId: form.get("roleId") || undefined });
  if (!parsed.success) return { error: "Choose a business and role from the list." };
  const { id: businessId, roleId } = parsed.data;
  const request = await getRequestInfo();
  const opened = await withSystem(async (tx) => {
    if (!(await loadView(tx, businessId, roleId))) return false;
    await tx.session.update({ where: { id: user.sessionId }, data: { viewBusinessId: businessId, viewRoleId: roleId } });
    await writeAudit(tx, request, { businessId, userId: user.id, action: "platform.view", targetType: roleId ? "Role" : undefined, targetId: roleId ?? undefined, result: "SUCCESS" });
    return true;
  });
  if (!opened) return { error: "That business or role is no longer available." };
  revalidatePath("/", "layout");
  redirect("/home");
}

export async function closeBusiness() {
  const user = await requireSuperAdmin();
  const request = await getRequestInfo();
  await withSystem(async (tx) => {
    await tx.session.update({ where: { id: user.sessionId }, data: { viewBusinessId: null, viewRoleId: null } });
    if (user.viewing) await writeAudit(tx, request, { businessId: user.viewing.business.id, userId: user.id, action: "platform.leave", result: "SUCCESS" });
  });
  revalidatePath("/", "layout");
  redirect("/super-admin");
}
