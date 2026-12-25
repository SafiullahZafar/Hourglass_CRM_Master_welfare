import { beforeEach, describe, expect, it } from "vitest";
import { changePassword, findUserByToken, homeFor, login, logout } from "@/server/auth/service";
import { withSystem } from "@/server/db";
import { takeAttempt } from "@/server/rate-limit";
import { clientIp } from "@/server/request";
import { createBusiness, PASSWORD, request } from "../support/factory";
import { ownerQuery } from "../support/test-db";

let b: Awaited<ReturnType<typeof createBusiness>>;

beforeEach(async () => {
  await ownerQuery('DELETE FROM "RateLimit"');
  b = await createBusiness();
});

async function signIn(email = b.email, password = PASSWORD) {
  const result = await login({ email, password }, request);
  if (!result.ok) throw new Error(`login failed: ${result.reason}`);
  return result.token;
}

describe("login", () => {
  it("signs in, ignoring email case, and stores only hashes", async () => {
    const token = await signIn(b.email.toUpperCase());
    expect((await findUserByToken(token))?.business?.id).toBe(b.id);
    expect(b.owner.passwordHash).toMatch(/^\$argon2id\$/);
    const { rows } = await ownerQuery('SELECT "tokenHash" FROM "Session" WHERE "userId" = $1', [b.owner.id]);
    expect(rows).toHaveLength(1);
    expect(rows[0].tokenHash).not.toBe(token);
  });

  it("gives the same answer for a wrong password, unknown email and bad input", async () => {
    const invalid = { ok: false, reason: "invalid" };
    expect(await login({ email: b.email, password: "wrong" }, request)).toEqual(invalid);
    expect(await login({ email: "nobody@example.invalid", password: PASSWORD }, request)).toEqual(invalid);
    expect(await login({ email: "' OR 1=1 --", password: PASSWORD }, request)).toEqual(invalid);
    expect(await login({ email: { contains: "@" }, password: PASSWORD }, request)).toEqual(invalid);
  });

  it("stops after 5 attempts for one email, even with the right password", async () => {
    for (let i = 0; i < 5; i++) await login({ email: b.email, password: "wrong" }, request);
    expect(await login({ email: b.email, password: PASSWORD }, request)).toEqual({ ok: false, reason: "rate_limited" });
  });

  it("counts simultaneous attempts exactly", async () => {
    const allowed = await Promise.all(Array.from({ length: 20 }, () => takeAttempt("race", 5, 60)));
    expect(allowed.filter(Boolean)).toHaveLength(5);
  });

  it("replaces the old session on a new login", async () => {
    const first = await signIn();
    await login({ email: b.email, password: PASSWORD }, request, first);
    expect(await findUserByToken(first)).toBeNull();
  });
});

describe("sessions end", () => {
  it.each([
    ["the user is blocked", () => withSystem((tx) => tx.user.updateMany({ where: { id: b.owner.id }, data: { status: "BLOCKED" } }))],
    ["the business is blocked", () => withSystem((tx) => tx.business.updateMany({ where: { id: b.id }, data: { status: "BLOCKED" } }))],
    ["the session expires", () => ownerQuery(`UPDATE "Session" SET "expiresAt" = now() - interval '1 second' WHERE "userId" = $1`, [b.owner.id])],
    ["the user is idle for over an hour", () => ownerQuery(`UPDATE "Session" SET "lastSeenAt" = now() - interval '61 minutes' WHERE "userId" = $1`, [b.owner.id])],
  ])("when %s", async (_name, change) => {
    const token = await signIn();
    expect(await findUserByToken(token)).not.toBeNull();
    await change();
    expect(await findUserByToken(token)).toBeNull();
  });

  it("on sign out", async () => {
    const token = await signIn();
    await logout(token, request);
    expect(await findUserByToken(token)).toBeNull();
  });

  it("refuses login to a blocked business", async () => {
    await withSystem((tx) => tx.business.updateMany({ where: { id: b.id }, data: { status: "BLOCKED" } }));
    expect(await login({ email: b.email, password: PASSWORD }, request)).toEqual({ ok: false, reason: "invalid" });
  });
});

describe("change password", () => {
  const next = "a brand new password";

  it("needs the current password, then ends every other session", async () => {
    const [first, second] = [await signIn(), await signIn()];
    const user = (await findUserByToken(first))!;
    const attempt = (currentPassword: string) =>
      changePassword(user, { currentPassword, newPassword: next, confirmPassword: next }, request);

    expect((await attempt("wrong")).ok).toBe(false);
    const changed = await attempt(PASSWORD);
    expect(changed.ok).toBe(true);
    expect(await findUserByToken(first)).toBeNull();
    expect(await findUserByToken(second)).toBeNull();
    expect((await login({ email: b.email, password: PASSWORD }, request)).ok).toBe(false);
    expect((await login({ email: b.email, password: next }, request)).ok).toBe(true);
  });

  it("sends a user with a temporary password to change it", () => {
    expect(homeFor({ type: "OWNER", mustChangePassword: true })).toBe("/change-password");
  });
});

it("never writes passwords, tokens or emails to the logs", async () => {
  const token = await signIn();
  await login({ email: b.email, password: "wrong-secret-value" }, request);
  const { rows } = await ownerQuery('SELECT * FROM "AuditLog"');
  const text = JSON.stringify(rows);
  expect(rows.length).toBeGreaterThan(1);
  for (const secret of [PASSWORD, "wrong-secret-value", token, b.email]) expect(text).not.toContain(secret);
});

it("ignores forged proxy addresses", () => {
  expect(clientIp("6.6.6.6, 203.0.113.9", 1)).toBe("203.0.113.9");
  expect(clientIp("6.6.6.6", 0)).toBe("direct");
});
