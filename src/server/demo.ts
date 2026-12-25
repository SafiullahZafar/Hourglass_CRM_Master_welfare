import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { ROLE_TEMPLATES } from "@/lib/permissions";
import { fillDemo } from "./app/sample-data";
import { writeAudit, type RequestInfo } from "./audit";
import { hashPassword } from "./auth/password";
import { createSession } from "./auth/service";
import { withSystem } from "./db";
import { getEnv } from "./env";
import { takeAttempt } from "./rate-limit";

const DEMO_HOURS = 24;
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
export const DEMO_ROLES = ["OWNER", ...ROLE_TEMPLATES.map((r) => r.code)];

const findDemo = (token: string | undefined) =>
  token
    ? withSystem((tx) => tx.business.findFirst({ where: { demoTokenHash: hashToken(token), kind: "DEMO", status: "ACTIVE", expiresAt: { gt: new Date() } } }))
    : Promise.resolve(null);

export async function getDemo(token: string | undefined) {
  const demo = await findDemo(token);
  return demo && { name: demo.name, expiresAt: demo.expiresAt! };
}

export type DemoResult = { ok: true; demoToken: string; sessionToken: string; expiresAt: Date } | { ok: false; error: string };

/** Opens this browser's workspace as the chosen role, creating the workspace on first use. */
export async function enterDemo(role: unknown, oldToken: string | undefined, oldSession: string | undefined, request: RequestInfo): Promise<DemoResult> {
  if (typeof role !== "string" || !DEMO_ROLES.includes(role)) return { ok: false, error: "Choose one of the roles." };
  let demo = await findDemo(oldToken);
  let demoToken = oldToken ?? "";

  if (!demo) {
    if (!(await takeAttempt(`demo:${request.ip}`, getEnv().DEMO_LIMIT_PER_IP, 86_400))) {
      return { ok: false, error: "The daily demo limit for your network has been reached. Please try again tomorrow." };
    }
    await deleteExpiredDemos();
    demoToken = randomBytes(32).toString("base64url");
    // Nobody knows this password, and password login refuses demo accounts anyway.
    const passwordHash = await hashPassword(randomBytes(32).toString("base64url"));
    demo = await withSystem(async (tx) => {
      const [{ number }] = await tx.$queryRaw<{ number: number }[]>`SELECT nextval('demo_number_seq')::int AS number`;
      const business = await tx.business.create({
        data: { name: `demo_${number}`, kind: "DEMO", demoNumber: number, demoTokenHash: hashToken(demoToken), expiresAt: new Date(Date.now() + DEMO_HOURS * 3_600_000) },
      });
      await fillDemo(tx, business.id, number, passwordHash);
      return business;
    });
  }

  const { id: businessId, expiresAt } = demo;
  const sessionToken = await withSystem(async (tx) => {
    const matches = await tx.user.findMany({
      where: { businessId, status: "ACTIVE", ...(role === "OWNER" ? { type: "OWNER" } : { type: "EMPLOYEE", role: { code: role } }) },
    });
    // The person named on the demo page first, or a colleague if that account was changed.
    const user = matches.find((u) => u.email.startsWith(`${role.toLowerCase()}@`)) ?? matches[0];
    if (!user) return null;
    await tx.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    if (oldSession) await tx.session.deleteMany({ where: { tokenHash: hashToken(oldSession) } });
    await writeAudit(tx, request, { businessId, userId: user.id, action: "demo.enter", result: "SUCCESS" });
    return createSession(tx, user.id, request, expiresAt!);
  });
  if (!sessionToken) return { ok: false, error: "Nobody active has this role in your demo. Open it as the owner to change that." };
  return { ok: true, demoToken, sessionToken, expiresAt: expiresAt! };
}

export async function deleteExpiredDemos() {
  return withSystem(async (tx) => {
    const { count } = await tx.business.deleteMany({ where: { kind: "DEMO", expiresAt: { lte: new Date() } } });
    return count;
  });
}
