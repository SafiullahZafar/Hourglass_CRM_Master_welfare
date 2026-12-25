import "server-only";
import { createHash } from "node:crypto";
import { unscoped } from "./db";

/** Keys are hashed so emails and IPs are not stored here in readable form. */
const hashKey = (key: string) => createHash("sha256").update(key).digest("hex");

/** Counts this attempt and returns false once the limit is passed. One statement, so it is race-safe. */
export async function takeAttempt(key: string, limit: number, windowSeconds: number): Promise<boolean> {
  const rows = await unscoped().$queryRaw<{ count: number }[]>`
    INSERT INTO "RateLimit" ("key", "count", "expiresAt")
    VALUES (${hashKey(key)}, 1, now() + make_interval(secs => ${windowSeconds}))
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "RateLimit"."expiresAt" <= now() THEN 1 ELSE "RateLimit"."count" + 1 END,
      "expiresAt" = CASE WHEN "RateLimit"."expiresAt" <= now() THEN excluded."expiresAt" ELSE "RateLimit"."expiresAt" END
    RETURNING "count"`;
  return rows[0].count <= limit;
}

export async function clearAttempts(key: string) {
  await unscoped().rateLimit.deleteMany({ where: { key: hashKey(key) } });
}
