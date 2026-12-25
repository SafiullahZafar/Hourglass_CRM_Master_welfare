import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { findUserByToken, homeFor, SESSION_HOURS, type CurrentUser } from "./service";

const COOKIE = "__Host-session";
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
  return (await getCurrentUser()) ?? redirect("/login");
}

export async function requireSuperAdmin(): Promise<CurrentUser> {
  const user = await requireSignedIn();
  if (user.mustChangePassword || user.type !== "SUPER_ADMIN") redirect(homeFor(user));
  return user;
}

export async function requireBusinessUser(): Promise<CurrentUser & { business: { id: string; name: string } }> {
  const user = await requireSignedIn();
  if (user.mustChangePassword || !user.business) redirect(homeFor(user));
  return { ...user, business: user.business };
}
