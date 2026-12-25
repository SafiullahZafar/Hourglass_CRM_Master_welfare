import "server-only";
import type { Tx } from "../db";
import { ALL_PERMISSIONS, isPermission, type Permission } from "@/lib/permissions";

export type Viewing = {
  business: { id: string; name: string; isDemo: boolean; expiresAt: Date | null };
  type: "OWNER" | "EMPLOYEE";
  roleId: string | null;
  roleName: string;
  roleCode: string | null;
  permissions: Permission[];
  /** Pages that show "my cases" need a person. This is one who has the role, or an owner. */
  person: { id: string; name: string; hasRole: boolean };
  roles: { id: string; name: string }[];
};

/** What a super admin sees with a business open. Null when the business, demo or role is gone. */
export async function loadView(tx: Tx, businessId: string, roleId: string | null): Promise<Viewing | null> {
  const business = await tx.business.findUnique({ where: { id: businessId }, include: { roles: { orderBy: { name: "asc" } } } });
  if (!business || (business.expiresAt && business.expiresAt <= new Date())) return null;
  const role = roleId ? business.roles.find((r) => r.id === roleId) : null;
  if (role === undefined) return null;
  const order = [{ status: "asc" }, { createdAt: "asc" }, { name: "asc" }] as const;
  const holder = role && (await tx.user.findFirst({ where: { businessId, roleId: role.id }, orderBy: [...order] }));
  const person = holder ?? (await tx.user.findFirst({ where: { businessId, type: "OWNER" }, orderBy: [...order] }));
  if (!person) return null;
  return {
    business: { id: business.id, name: business.name, isDemo: business.kind === "DEMO", expiresAt: business.expiresAt },
    type: role ? "EMPLOYEE" : "OWNER",
    roleId: role?.id ?? null,
    roleName: role?.name ?? "Owner",
    roleCode: role?.code ?? null,
    permissions: role ? role.permissions.filter(isPermission) : ALL_PERMISSIONS,
    person: { id: person.id, name: person.name, hasRole: !role || Boolean(holder) },
    roles: business.roles.map(({ id, name }) => ({ id, name })),
  };
}
