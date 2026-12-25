"use server";

import { z } from "zod";
import type { FormState } from "@/lib/form-state";
import { CONNECTORS, REQUEST_STEPS } from "@/lib/options";
import { isPermission } from "@/lib/permissions";
import { hashPassword, newPasswordSchema } from "../../auth/password";
import { can, type BusinessUser } from "../../auth/session";
import { withSystem, type Tx } from "../../db";
import { nextReference, run, UserError } from "../action";
import { checked, email, id, list, maybeId, maybeText, text, whole } from "../fields";

/** Nobody can hand out, or take over, access they do not have themselves. */
const assertHolds = (user: BusinessUser, permissions: string[]) => {
  if (permissions.some((p) => !isPermission(p) || !can(user, p))) throw new UserError("This role has permissions you do not have yourself, so you cannot give or manage it.");
};
async function findRole(tx: Tx, user: BusinessUser, roleId: string) {
  const role = await tx.role.findUnique({ where: { id: roleId } });
  if (!role) throw new UserError("Choose a role from the list.");
  assertHolds(user, role.permissions);
  return role;
}
async function findEmployee(tx: Tx, user: BusinessUser, employeeId: string) {
  const employee = await tx.user.findFirst({ where: { id: employeeId, type: "EMPLOYEE" }, include: { role: true } });
  if (!employee) throw new UserError("That employee is not available to you.");
  if (employee.id === user.id) throw new UserError("You cannot change your own access.");
  return employee;
}

export async function addEmployee(_: FormState, form: FormData) {
  return run(form, { permission: "user.manage", schema: z.object({ name: text(120), email, roleId: id, password: newPasswordSchema }), audit: "user.create", target: "User" }, async ({ tx, user, data, businessId }) => {
    const role = await findRole(tx, user, data.roleId);
    // Demo accounts get an address nobody can own, so a demo can never block a real person's email.
    const address = user.business.isDemo ? `${data.email.split("@")[0]}.${businessId.slice(0, 8)}@demo.invalid` : data.email;
    const saved = await tx.user.create({ data: { businessId, type: "EMPLOYEE", name: data.name, email: address, roleId: role.id, passwordHash: await hashPassword(data.password) } });
    return { message: `${data.name} added. They must change the password when they first sign in.`, targetId: saved.id };
  });
}

export async function updateEmployee(_: FormState, form: FormData) {
  return run(form, { permission: "user.manage", schema: z.object({ id, name: text(120), roleId: id, capacity: whole(0, 200) }), audit: "user.update", target: "User" }, async ({ tx, user, data }) => {
    const employee = await findEmployee(tx, user, data.id);
    if (employee.roleId !== data.roleId) {
      assertHolds(user, employee.role?.permissions ?? []);
      await findRole(tx, user, data.roleId);
    }
    await tx.user.update({ where: { id: employee.id }, data: { name: data.name, roleId: data.roleId, capacity: data.capacity } });
    return { message: "Employee saved. New access applies straight away.", targetId: employee.id };
  });
}

export async function setEmployeeStatus(_: FormState, form: FormData) {
  return run(form, { permission: "user.manage", schema: z.object({ id, status: z.enum(["ACTIVE", "BLOCKED"]) }), audit: "user.status", target: "User" }, async ({ tx, user, data }) => {
    const employee = await findEmployee(tx, user, data.id);
    await tx.user.update({ where: { id: employee.id }, data: { status: data.status } });
    return { message: data.status === "BLOCKED" ? "Blocked. They are signed out now." : "Access restored", targetId: employee.id };
  });
}

export async function resetEmployeePassword(_: FormState, form: FormData) {
  return run(form, { permission: "user.manage", schema: z.object({ id, password: newPasswordSchema }), audit: "user.password_reset", target: "User" }, async ({ tx, user, data }) => {
    const employee = await findEmployee(tx, user, data.id);
    // Setting someone's password would let you sign in as them.
    assertHolds(user, employee.role?.permissions ?? []);
    if (user.business.isDemo) throw new UserError("Passwords are not used in the demo.");
    await tx.user.update({ where: { id: employee.id }, data: { passwordHash: await hashPassword(data.password), mustChangePassword: true } });
    await withSystem((all) => all.session.deleteMany({ where: { userId: employee.id } }));
    return { message: "Temporary password set and all devices signed out", targetId: employee.id };
  });
}

export async function saveRole(_: FormState, form: FormData) {
  return run(form, { permission: "role.manage", schema: z.object({ id: maybeId, name: text(60), description: maybeText(200), permissions: list() }), audit: "role.save", target: "Role" }, async ({ tx, user, data, businessId }) => {
    assertHolds(user, data.permissions);
    const values = { name: data.name, description: data.description ?? "", permissions: data.permissions };
    if (!data.id) return { message: "Role created", targetId: (await tx.role.create({ data: { ...values, businessId } })).id };
    const role = await findRole(tx, user, data.id);
    if (await tx.user.count({ where: { id: user.id, roleId: role.id } })) throw new UserError("You cannot change your own role.");
    await tx.role.update({ where: { id: role.id }, data: values });
    return { message: "Role saved. It applies to everyone with this role straight away.", targetId: role.id };
  });
}

export async function deleteRole(_: FormState, form: FormData) {
  return run(form, { permission: "role.manage", schema: z.object({ id }), audit: "role.delete", target: "Role" }, async ({ tx, user, data }) => {
    const role = await findRole(tx, user, data.id);
    if (await tx.user.count({ where: { roleId: role.id } })) throw new UserError("Move the employees with this role to another role first.");
    await tx.role.delete({ where: { id: role.id } });
    return { message: "Role deleted", targetId: role.id };
  });
}

export async function addField(_: FormState, form: FormData) {
  const schema = z.object({ label: text(120), type: z.enum(["TEXT", "NUMBER", "DATE", "CHECKBOX", "SELECT"]), options: maybeText(1000), required: checked });
  return run(form, { permission: "form.manage", schema, audit: "form.create", target: "FormField" }, async ({ tx, data, businessId }) => {
    const options = data.type === "SELECT" ? [...new Set((data.options ?? "").split("\n").map((o) => o.trim()).filter(Boolean))] : [];
    if (data.type === "SELECT" && options.length < 2) throw new UserError("A list needs at least two options, one on each line.");
    const key = data.label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 60);
    if (!key) throw new UserError("Use letters or numbers in the label.");
    const position = await tx.formField.count();
    const saved = await tx.formField.create({ data: { businessId, entity: "INTERACTION", key, label: data.label, type: data.type, options, required: data.required && data.type !== "CHECKBOX", position } });
    return { message: "Saved as a draft. Publish it to use it.", targetId: saved.id };
  });
}

export async function setFieldStatus(_: FormState, form: FormData) {
  return run(form, { permission: "form.manage", schema: z.object({ id, status: z.enum(["PUBLISHED", "RETIRED"]) }), audit: "form.status", target: "FormField" }, async ({ tx, data }) => {
    await tx.formField.update({ where: { id: data.id }, data: { status: data.status } });
    return { message: data.status === "PUBLISHED" ? "Published. It is on the interaction form now." : "Retired. Old answers are kept.", targetId: data.id };
  });
}

export async function runConnector(_: FormState, form: FormData) {
  return run(form, { permission: "connection.manage", schema: z.object({ connector: z.enum(CONNECTORS.map(([name]) => name)) }), audit: "connection.test", target: "ConnectorRun" }, async ({ tx, data, businessId }) => {
    const saved = await tx.connectorRun.create({ data: { businessId, connector: data.connector, status: "SUCCESS", events: 1, detail: "Practice run finished. Nothing was sent or received." } });
    return { message: `${data.connector} practice run finished`, targetId: saved.id };
  });
}

export async function addRequest(_: FormState, form: FormData) {
  return run(form, { permission: "governance.requests", schema: z.object({ type: text(80) }), audit: "governance.create", target: "GovernanceRequest" }, async ({ tx, user, data, businessId }) => {
    const saved = await tx.governanceRequest.create({ data: { businessId, type: data.type, ownerId: user.id, dueAt: new Date(Date.now() + 30 * 86_400_000), reference: await nextReference(tx, businessId, "SAR") } });
    return { message: `${saved.reference} added`, targetId: saved.id };
  });
}

export async function advanceRequest(_: FormState, form: FormData) {
  return run(form, { permission: "governance.requests", schema: z.object({ id, confirmed: checked }), audit: "governance.advance", target: "GovernanceRequest" }, async ({ tx, user, data }) => {
    const item = await tx.governanceRequest.findUnique({ where: { id: data.id } });
    const step = REQUEST_STEPS.findIndex(([v]) => v === item?.status);
    if (!item || step < 0 || step === REQUEST_STEPS.length - 1) throw new UserError("This request is already complete.");
    const next = REQUEST_STEPS[step + 1][0];
    if (["REVIEW", "REDACTION"].includes(next) && !data.confirmed) throw new UserError("Tick the box to confirm the check was done.");
    const { count } = await tx.governanceRequest.updateMany({
      where: { id: item.id, status: item.status },
      data: { status: next, ownerId: item.ownerId ?? user.id, ...(next === "REVIEW" ? { identityVerified: true } : {}), ...(next === "REDACTION" ? { redactionChecked: true } : {}) },
    });
    if (!count) throw new UserError("Someone else has just updated this request.");
    return { message: "Request moved to the next step", targetId: item.id };
  });
}

export async function saveRetention(_: FormState, form: FormData) {
  const schema = z.object({ id: maybeId, category: text(80), months: whole(1, 600), hold: checked, holdReason: maybeText(300) }).refine((v) => !v.hold || v.holdReason, { path: ["holdReason"], message: "Say why it is on hold" });
  return run(form, { permission: "governance.settings", schema, audit: "governance.retention", target: "RetentionRule" }, async ({ tx, data: { id: ruleId, ...data }, businessId }) => {
    const values = { ...data, holdReason: data.hold ? data.holdReason : null };
    const saved = ruleId ? await tx.retentionRule.update({ where: { id: ruleId }, data: values }) : await tx.retentionRule.create({ data: { ...values, businessId } });
    return { message: "Rule saved", targetId: saved.id };
  });
}
