import { Router } from "express";
import { LoginRequestSchema, DemoSessionRequestSchema } from "@hourglass/contracts";
import { prisma } from "../../core/prisma.js";
import { createSession, revokeSession, setSessionCookies, clearSessionCookies, verifyPassword, requireAuth, requireCsrf, SESSION_COOKIE } from "../../core/auth.js";
import { recordAudit } from "../../core/audit.js";
import { unauthorized } from "../../core/errors.js";
import { requestId as reqId } from "../../core/requestId.js";

export const authRouter = Router();

const DEMO_MODE = process.env.DEMO_MODE === "true";

function safeStaffView(staff: { id: string; email: string; displayName: string; roleCode: string; teamId: string | null }) {
  return { id: staff.id, email: staff.email, displayName: staff.displayName, roleCode: staff.roleCode, teamId: staff.teamId };
}

authRouter.post("/login", async (req, res, next) => {
  try {
    const body = LoginRequestSchema.parse(req.body);
    const staff = await prisma.staff.findUnique({ where: { email: body.email } });
    const genericError = unauthorized("Invalid email or password");
    if (!staff || !staff.enabled || !verifyPassword(body.password, staff.passwordHash)) {
      await recordAudit({ tenantId: staff?.tenantId ?? "unknown", actorStaffId: staff?.id ?? null, action: "auth.login", result: "DENIED" });
      next(genericError);
      return;
    }
    const session = await createSession(staff.id);
    setSessionCookies(res, session);
    await recordAudit({ tenantId: staff.tenantId, actorStaffId: staff.id, action: "auth.login", result: "SUCCESS" });
    res.json({ data: safeStaffView(staff), requestId: reqId(res) });
  } catch (err) {
    next(err);
  }
});

/** Local-demo-only persona switcher. Ends any previous session before starting a new one. */
authRouter.post("/demo-session", async (req, res, next) => {
  try {
    if (!DEMO_MODE) {
      next(unauthorized("Demo persona switching is disabled outside the local demo environment"));
      return;
    }
    const body = DemoSessionRequestSchema.parse(req.body);
    const previousToken = req.cookies?.[SESSION_COOKIE] as string | undefined;
    if (previousToken) {
      await revokeSession(previousToken);
    }
    const staff = await prisma.staff.findUnique({ where: { email: body.personaEmail } });
    if (!staff || !staff.enabled) {
      next(unauthorized("Unknown or disabled demo persona"));
      return;
    }
    const session = await createSession(staff.id);
    setSessionCookies(res, session);
    await recordAudit({ tenantId: staff.tenantId, actorStaffId: staff.id, action: "auth.demoSession", result: "SUCCESS" });
    res.json({ data: safeStaffView(staff), requestId: reqId(res) });
  } catch (err) {
    next(err);
  }
});

/** Labelled simulation only -- no real Microsoft credentials are collected or checked. */
authRouter.post("/challenge", (req, res) => {
  res.json({ data: { challengeId: "demo-challenge", label: "Demo MFA (simulated) -- enter 000000", expiresInSeconds: 120 }, requestId: reqId(res) });
});
authRouter.post("/challenge/verify", (req, res, next) => {
  const { code } = req.body ?? {};
  if (code !== "000000") {
    next(unauthorized("Invalid demo MFA code"));
    return;
  }
  res.json({ data: { verified: true }, requestId: reqId(res) });
});

authRouter.post("/logout", requireCsrf, async (req, res, next) => {
  try {
    const token = req.cookies?.[SESSION_COOKIE] as string | undefined;
    if (token) await revokeSession(token);
    clearSessionCookies(res);
    res.json({ data: { ok: true }, requestId: reqId(res) });
  } catch (err) {
    next(err);
  }
});

authRouter.get("/me", requireAuth, (req, res) => {
  res.json({
    data: {
      staffId: req.auth!.staffId,
      displayName: req.auth!.displayName,
      roleCode: req.auth!.roleCode,
      teamId: req.auth!.teamId,
    },
    requestId: reqId(res),
  });
});
