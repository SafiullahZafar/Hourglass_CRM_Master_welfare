import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { writeAudit, type RequestInfo } from "../audit";
import { withSystem, type Tx } from "../db";
import { getEnv } from "../env";
import { ALL_PERMISSIONS, isPermission, type Permission } from "@/lib/permissions";
import { loadView, type Viewing } from "../platform/view";
import { clearAttempts, takeAttempt } from "../rate-limit";
import { checkPassword, hashPassword, newPasswordSchema } from "./password";

export const SESSION_HOURS = 12;
const IDLE_MINUTES = 60;
const ATTEMPT_WINDOW = 15 * 60;
const ATTEMPTS_PER_EMAIL = 5;
const ATTEMPTS_PER_IP = 50;

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  password: z.string().min(1).max(128),
});

export type CurrentUser = {
  id: string;
  sessionId: string;
  name: string;
  type: "SUPER_ADMIN" | "OWNER" | "EMPLOYEE";
  mustChangePassword: boolean;
  roleName: string;
  roleCode: string | null;
  permissions: Permission[];
  business: { id: string; name: string; isDemo: boolean; expiresAt: Date | null } | null;
  /** Set only for a super admin who has a business open. */
  viewing: Viewing | null;
};

export function homeFor(user: Pick<CurrentUser, "type" | "mustChangePassword">): string {
  if (user.mustChangePassword) return "/change-password";
  return user.type === "SUPER_ADMIN" ? getEnv().SUPER_ADMIN_REDIRECT : "/home";
}

type AccessFields = {
  status: string;
  business: { status: string; expiresAt: Date | null } | null;
};

function hasAccess(user: AccessFields): boolean {
  if (user.status !== "ACTIVE") return false;
  if (!user.business) return true;
  return user.business.status === "ACTIVE" && (!user.business.expiresAt || user.business.expiresAt > new Date());
}

export async function createSession(tx: Tx, userId: string, request: RequestInfo, latest?: Date): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  const usual = new Date(Date.now() + SESSION_HOURS * 3_600_000);
  const expiresAt = latest && latest < usual ? latest : usual;
  await tx.session.create({ data: { tokenHash: hashToken(token), userId, expiresAt, ...request } });
  return token;
}

export type LoginResult =
  | { ok: true; token: string; redirectTo: string }
  | { ok: false; reason: "invalid" | "rate_limited" };

export async function login(input: unknown, request: RequestInfo, oldToken?: string): Promise<LoginResult> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) return { ok: false, reason: "invalid" };
  const { email, password } = parsed.data;

  const emailKey = `login:email:${email}`;
  const ipAllowed = await takeAttempt(`login:ip:${request.ip}`, ATTEMPTS_PER_IP, ATTEMPT_WINDOW);
  const emailAllowed = await takeAttempt(emailKey, ATTEMPTS_PER_EMAIL, ATTEMPT_WINDOW);
  if (!ipAllowed || !emailAllowed) {
    await withSystem((tx) =>
      writeAudit(tx, request, { businessId: null, userId: null, action: "auth.rate_limited", result: "DENIED" }),
    );
    return { ok: false, reason: "rate_limited" };
  }

  const found = await withSystem((tx) => tx.user.findUnique({ where: { email }, select: { passwordHash: true } }));
  const passwordOk = await checkPassword(password, found?.passwordHash);

  const result = await withSystem(async (tx): Promise<LoginResult> => {
    // Read again: the account may have been blocked or changed while the password was checked.
    const user = await tx.user.findUnique({ where: { email }, include: { business: true } });
    const allowed = passwordOk && user !== null && user.passwordHash === found?.passwordHash && hasAccess(user) && user.business?.kind !== "DEMO";
    await writeAudit(tx, request, {
      businessId: user?.businessId ?? null,
      userId: user?.id ?? null,
      action: "auth.login",
      result: allowed ? "SUCCESS" : "DENIED",
    });
    if (!allowed) return { ok: false, reason: "invalid" };

    if (oldToken) await tx.session.deleteMany({ where: { tokenHash: hashToken(oldToken) } });
    await tx.session.deleteMany({ where: { userId: user.id, expiresAt: { lte: new Date() } } });
    await tx.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    return { ok: true, token: await createSession(tx, user.id, request), redirectTo: homeFor(user) };
  });

  if (result.ok) await clearAttempts(emailKey);
  return result;
}

export async function findUserByToken(token: string | undefined): Promise<CurrentUser | null> {
  if (!token) return null;
  return withSystem(async (tx) => {
    const session = await tx.session.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { user: { include: { business: true, role: true } } },
    });
    if (!session) return null;

    const now = Date.now();
    const idleMs = now - session.lastSeenAt.getTime();
    if (session.expiresAt.getTime() <= now || idleMs > IDLE_MINUTES * 60_000 || !hasAccess(session.user)) {
      await tx.session.deleteMany({ where: { id: session.id } });
      return null;
    }
    if (idleMs > 60_000) {
      await tx.session.updateMany({ where: { id: session.id }, data: { lastSeenAt: new Date() } });
    }

    const { user } = session;
    const viewing = user.type === "SUPER_ADMIN" && session.viewBusinessId ? await loadView(tx, session.viewBusinessId, session.viewRoleId) : null;
    return {
      id: user.id,
      sessionId: session.id,
      name: user.name,
      type: user.type,
      mustChangePassword: user.mustChangePassword,
      roleName: user.type === "SUPER_ADMIN" ? "Super admin" : user.type === "OWNER" ? "Owner" : (user.role?.name ?? "No role yet"),
      roleCode: user.role?.code ?? null,
      permissions: user.type === "OWNER" ? ALL_PERMISSIONS : user.type === "EMPLOYEE" ? (user.role?.permissions ?? []).filter(isPermission) : [],
      business: user.business && {
        id: user.business.id,
        name: user.business.name,
        isDemo: user.business.kind === "DEMO",
        expiresAt: user.business.expiresAt,
      },
      viewing,
    };
  });
}

export async function logout(token: string | undefined, request: RequestInfo) {
  if (!token) return;
  await withSystem(async (tx) => {
    const session = await tx.session.findUnique({ where: { tokenHash: hashToken(token) }, include: { user: true } });
    if (!session) return;
    await tx.session.deleteMany({ where: { id: session.id } });
    await writeAudit(tx, request, {
      businessId: session.user.businessId,
      userId: session.userId,
      action: "auth.logout",
      result: "SUCCESS",
    });
  });
}

const changePasswordSchema = z
  .object({ currentPassword: z.string().min(1).max(128), newPassword: newPasswordSchema, confirmPassword: z.string() })
  .refine((v) => v.newPassword === v.confirmPassword, "The new passwords do not match")
  .refine((v) => v.newPassword !== v.currentPassword, "Choose a password you are not using now");

export type ChangePasswordResult = { ok: true; token: string; redirectTo: string } | { ok: false; message: string };

export async function changePassword(user: CurrentUser, input: unknown, request: RequestInfo): Promise<ChangePasswordResult> {
  if (user.business?.isDemo) return { ok: false, message: "Passwords cannot be changed in the demo" };
  const parsed = changePasswordSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };

  const key = `password:${user.id}`;
  if (!(await takeAttempt(key, ATTEMPTS_PER_EMAIL, ATTEMPT_WINDOW))) {
    return { ok: false, message: "Too many attempts. Try again in 15 minutes." };
  }

  const stored = await withSystem((tx) => tx.user.findUniqueOrThrow({ where: { id: user.id } }));
  const correct = await checkPassword(parsed.data.currentPassword, stored.passwordHash);
  const passwordHash = correct ? await hashPassword(parsed.data.newPassword) : undefined;

  const token = await withSystem(async (tx) => {
    // Matching the old hash stops two simultaneous changes from both succeeding.
    const changed = passwordHash
      ? await tx.user.updateMany({
          where: { id: user.id, passwordHash: stored.passwordHash, status: "ACTIVE" },
          data: { passwordHash, mustChangePassword: false },
        })
      : { count: 0 };
    await writeAudit(tx, request, {
      businessId: user.business?.id ?? null,
      userId: user.id,
      action: "auth.password_change",
      result: changed.count ? "SUCCESS" : "DENIED",
    });
    if (!changed.count) return null;
    await tx.session.deleteMany({ where: { userId: user.id } });
    return createSession(tx, user.id, request);
  });

  if (!token) return { ok: false, message: "The current password is not correct" };
  await clearAttempts(key);
  return { ok: true, token, redirectTo: homeFor({ type: user.type, mustChangePassword: false }) };
}
