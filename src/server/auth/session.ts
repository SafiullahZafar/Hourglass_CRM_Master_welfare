import "server-only";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import type { Permission } from "@/lib/permissions";
import { writeAudit } from "../audit";
import { withBusiness } from "../db";
import { getRequestInfo } from "../request";
import { findUserByToken, homeFor, SESSION_HOURS, type CurrentUser } from "./service";

const COOKIE = "__Host-session";
const DEMO_COOKIE = "__Host-demo";
const cookieOptions = { httpOnly: true, secure: true, sameSite: "lax", path: "/" } as const;

export async function readSessionCookie() {
  return (await cookies()).get(COOKIE)?.value;
}

export async function setSessionCookie(token: string) {
  (await cookies()).set(COOKIE, token, { ...cookieOptions, maxAge: SESSION_HOURS * 3600 });
}

export async function clearSessionCookie() {
  (await cookies()).set(COOKIE, "", { ...cookieOptions, maxAge: 0 });
}

export const getCurrentUser = cache(async () => findUserByToken(await readSessionCookie()));

/** Any signed-in user, including one who still has to change a temporary password. */
export async function requireSignedIn(): Promise<CurrentUser> {
  return (await getCurrentUser()) ?? redirect((await readDemoCookie()) ? "/demo" : "/login");
}

export async function requireSuperAdmin(): Promise<CurrentUser> {
  const user = await requireSignedIn();
  if (user.mustChangePassword || user.type !== "SUPER_ADMIN") redirect(homeFor(user));
  return user;
}

export type BusinessUser = CurrentUser & {
  business: NonNullable<CurrentUser["business"]>;
  /** Who is really signed in. Always use this for the log. It differs from "id" when a super admin is viewing. */
  actorId: string;
};

export async function requireBusinessUser(): Promise<BusinessUser> {
  const user = await requireSignedIn();
  if (user.mustChangePassword) redirect(homeFor(user));
  if (user.viewing) {
    const { business, type, roleName, roleCode, permissions, person } = user.viewing;
    return { ...user, id: person.id, actorId: user.id, business, type, roleName, roleCode, permissions };
  }
  if (!user.business) redirect(homeFor(user));
  return { ...user, actorId: user.id, business: user.business };
}

export const can = (user: Pick<CurrentUser, "permissions">, permission: Permission) => user.permissions.includes(permission);

/** For pages. Shows "not found" so the page does not reveal what exists. */
export async function requirePermission(...anyOf: Permission[]): Promise<BusinessUser> {
  const user = await requireBusinessUser();
  if (anyOf.some((p) => can(user, p))) return user;
  const request = await getRequestInfo();
  await withBusiness(user.business.id, (tx) => writeAudit(tx, request, { businessId: user.business.id, userId: user.actorId, action: "page.open", result: "DENIED" }));
  notFound();
}

export async function readDemoCookie() {
  return (await cookies()).get(DEMO_COOKIE)?.value;
}

export async function setDemoCookie(token: string, expires: Date) {
  (await cookies()).set(DEMO_COOKIE, token, { ...cookieOptions, expires });
}
