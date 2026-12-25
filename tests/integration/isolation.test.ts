import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { unscoped, withBusiness, withSystem } from "@/server/db";
import { createBusiness, request } from "../support/factory";
import { ownerQuery } from "../support/test-db";

let a: Awaited<ReturnType<typeof createBusiness>>;
let b: Awaited<ReturnType<typeof createBusiness>>;

const log = (businessId: string) => ({ businessId, action: "auth.login", result: "SUCCESS" as const, ...request });
const newUser = (businessId: string | null, type: "EMPLOYEE" | "SUPER_ADMIN" = "EMPLOYEE") => ({
  businessId, type, name: "X", email: `${randomUUID()}@example.invalid`, passwordHash: "x",
});

beforeAll(async () => {
  a = await createBusiness();
  b = await createBusiness();
  await withSystem((tx) => tx.auditLog.createMany({ data: [log(a.id), log(b.id)] }));
});

describe("one business cannot reach another", () => {
  it("reads only its own rows even when the query has no filter", async () => {
    const seen = await withBusiness(a.id, async (tx) => ({
      businesses: await tx.business.findMany(),
      users: await tx.user.findMany(),
      logs: await tx.auditLog.findMany(),
    }));
    expect(seen.businesses.map((x) => x.id)).toEqual([a.id]);
    expect(seen.users.map((x) => x.id)).toEqual([a.owner.id]);
    expect(seen.logs.length).toBe(1);
    expect(seen.logs[0].businessId).toBe(a.id);
  });

  it("cannot read, change or delete the other business's user by ID", async () => {
    const where = { id: b.owner.id };
    expect(await withBusiness(a.id, (tx) => tx.user.findUnique({ where }))).toBeNull();
    expect((await withBusiness(a.id, (tx) => tx.user.updateMany({ where, data: { name: "Hacked" } }))).count).toBe(0);
    expect((await withBusiness(a.id, (tx) => tx.user.deleteMany({ where }))).count).toBe(0);
    expect((await withBusiness(b.id, (tx) => tx.user.findUnique({ where })))?.name).toBe("Owner");
  });

  it("cannot add rows to, or move rows into, the other business", async () => {
    await expect(withBusiness(a.id, (tx) => tx.user.createMany({ data: newUser(b.id) }))).rejects.toThrow();
    await expect(
      withBusiness(a.id, (tx) => tx.user.updateMany({ where: { id: a.owner.id }, data: { businessId: b.id } })),
    ).rejects.toThrow();
  });

  it("sees nothing without a scope, and scope does not leak to later queries", async () => {
    await withSystem((tx) => tx.user.count());
    await withBusiness(a.id, (tx) => tx.user.count());
    const counts = await Promise.all(Array.from({ length: 20 }, () => unscoped().user.count()));
    expect(new Set(counts)).toEqual(new Set([0]));
  });

  it("keeps scopes apart when many requests run together", async () => {
    const results = await Promise.all(
      Array.from({ length: 40 }, (_, i) => {
        const id = i % 2 ? a.id : b.id;
        return withBusiness(id, (tx) => tx.user.findMany()).then((u) => u.every((x) => x.businessId === id) && u.length === 1);
      }),
    );
    expect(results.every(Boolean)).toBe(true);
  });
});

describe("database guards", () => {
  it("does not let the app create or promote a super admin, even with system scope", async () => {
    await expect(withSystem((tx) => tx.user.createMany({ data: newUser(null, "SUPER_ADMIN") }))).rejects.toThrow(/setup only/);
    await expect(
      withSystem((tx) => tx.user.updateMany({ where: { id: a.owner.id }, data: { type: "SUPER_ADMIN", businessId: null } })),
    ).rejects.toThrow(/setup only/);
  });

  it("does not let the app change or delete logs", async () => {
    await expect(withSystem((tx) => tx.auditLog.deleteMany())).rejects.toThrow(/permission denied/);
    await expect(withSystem((tx) => tx.auditLog.updateMany({ data: { action: "x" } }))).rejects.toThrow(/permission denied/);
  });

  it("has row-level security on every table that holds business data", async () => {
    const { rows } = await ownerQuery(
      `SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'public' AND c.relkind = 'r' AND NOT c.relrowsecurity ORDER BY 1`,
    );
    expect(rows.map((r) => r.relname)).toEqual(["RateLimit", "_prisma_migrations"]);
  });
});
