import { randomBytes, scryptSync, timingSafeEqual, createHash } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import type { RoleCode } from "@hourglass/contracts";
import { prisma } from "./prisma.js";
import { now } from "./clock.js";
import { unauthorized } from "./errors.js";

export const SESSION_COOKIE = "hg_session";
export const CSRF_COOKIE = "hg_csrf";
const SESSION_TTL_MS = 1000 * 60 * 60 * 8; // 8 hours, local demo only

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: {
        staffId: string;
        tenantId: string;
        roleCode: RoleCode;
        teamId: string | null;
        displayName: string;
      };
    }
  }
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const candidate = scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, "hex");
  if (candidate.length !== expected.length) return false;
  return timingSafeEqual(candidate, expected);
}

function digest(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function createSession(staffId: string): Promise<{ token: string; csrfToken: string; expiresAt: Date }> {
  const token = randomBytes(32).toString("hex");
  const csrfToken = randomBytes(16).toString("hex");
  const expiresAt = new Date(now().getTime() + SESSION_TTL_MS);
  await prisma.session.create({
    data: { staffId, tokenDigest: digest(token), expiresAt },
  });
  return { token, csrfToken, expiresAt };
}

export async function revokeSession(token: string): Promise<void> {
  await prisma.session.updateMany({
    where: { tokenDigest: digest(token), revokedAt: null },
    data: { revokedAt: now() },
  });
}

const cookieOpts = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: false, // local demo over http://127.0.0.1 only
  path: "/",
};

export function setSessionCookies(res: Response, session: { token: string; csrfToken: string; expiresAt: Date }): void {
  res.cookie(SESSION_COOKIE, session.token, { ...cookieOpts, expires: session.expiresAt });
  res.cookie(CSRF_COOKIE, session.csrfToken, { ...cookieOpts, httpOnly: false, expires: session.expiresAt });
}

export function clearSessionCookies(res: Response): void {
  res.clearCookie(SESSION_COOKIE, cookieOpts);
  res.clearCookie(CSRF_COOKIE, { ...cookieOpts, httpOnly: false });
}

/** Populates req.auth from the session cookie, or calls next(unauthorized()) */
export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const token = req.cookies?.[SESSION_COOKIE] as string | undefined;
  if (!token) {
    next(unauthorized("No session"));
    return;
  }
  const session = await prisma.session.findUnique({
    where: { tokenDigest: digest(token) },
    include: { staff: true },
  });
  if (!session || session.revokedAt || session.expiresAt.getTime() < now().getTime() || !session.staff.enabled) {
    next(unauthorized("Session invalid or expired"));
    return;
  }
  req.auth = {
    staffId: session.staff.id,
    tenantId: session.staff.tenantId,
    roleCode: session.staff.roleCode as RoleCode,
    teamId: session.staff.teamId,
    displayName: session.staff.displayName,
  };
  next();
}

/** Double-submit CSRF check for state-changing requests. */
export function requireCsrf(req: Request, _res: Response, next: NextFunction): void {
  const cookieToken = req.cookies?.[CSRF_COOKIE] as string | undefined;
  const headerToken = req.header("x-csrf-token");
  if (!cookieToken || !headerToken || cookieToken !== headerToken) {
    next(unauthorized("Missing or invalid CSRF token"));
    return;
  }
  next();
}
