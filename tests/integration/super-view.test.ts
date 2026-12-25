import { randomUUID } from "node:crypto";
import { beforeAll, beforeEach, expect, it, vi } from "vitest";

const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (k: string) => (jar.has(k) ? { value: jar.get(k)! } : undefined), set: (k: string, v: string) => jar.set(k, v) }),
  headers: async () => new Headers({ "user-agent": "vitest" }),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => { throw new Error(`redirect:${to}`); },
  notFound: () => { throw new Error("not-found"); },
}));

import { claimItem } from "@/server/app/actions/intake";
import { createSession } from "@/server/auth/service";
import { requireBusinessUser, requirePermission } from "@/server/auth/session";
import { withBusiness, withSystem } from "@/server/db";
import { enterDemo } from "@/server/demo";
import { closeBusiness, openBusiness } from "@/server/platform/actions";
import { request } from "../support/factory";
import { ownerQuery } from "../support/test-db";

const form = (values: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(values)) f.set(k, v); return f; };
let demoId: string, demoSession: string, superId: string;

beforeAll(async () => {
  superId = (await ownerQuery(`INSERT INTO "User" ("type","name","email","passwordHash","mustChangePassword","updatedAt") VALUES ('SUPER_ADMIN','Super',$1,'x',false,now()) RETURNING "id"`, [`super-${randomUUID()}@example.invalid`])).rows[0].id;
});

beforeEach(async () => {
  const demo = await enterDemo("OWNER", undefined, undefined, { ...request, ip: randomUUID() });
  if (!demo.ok) throw new Error(demo.error);
  demoSession = demo.sessionToken;
  jar.set("__Host-session", demoSession);
  demoId = (await requireBusinessUser()).business.id;
  jar.set("__Host-session", await withSystem((tx) => createSession(tx, superId, request)));
}, 60_000);

it("a super admin sees a business as its owner or a role, and cannot change anything", async () => {
  await expect(requireBusinessUser()).rejects.toThrow("redirect:");
  await expect(openBusiness({}, form({ id: demoId }))).rejects.toThrow("redirect:/home");
  expect(await requirePermission("governance.settings")).toMatchObject({ type: "OWNER", actorId: superId, business: { id: demoId } });

  const item = await withBusiness(demoId, (tx) => tx.inboxItem.findFirstOrThrow({ where: { status: "NEW" } }));
  expect((await claimItem({}, form({ id: item.id }))).error).toMatch(/viewing only/);
  expect(await withBusiness(demoId, (tx) => tx.inboxItem.findUniqueOrThrow({ where: { id: item.id } }))).toMatchObject({ status: "NEW" });

  const role = await withBusiness(demoId, (tx) => tx.role.findFirstOrThrow({ where: { code: "TRAINING" } }));
  await expect(openBusiness({}, form({ id: demoId, roleId: role.id }))).rejects.toThrow("redirect:/home");
  await requirePermission("training.manage");
  await expect(requirePermission("case.view")).rejects.toThrow("not-found");

  await expect(closeBusiness()).rejects.toThrow("redirect:/super-admin");
  await expect(requireBusinessUser()).rejects.toThrow("redirect:");
  const log = await withBusiness(demoId, (tx) => tx.auditLog.findMany({ where: { userId: superId }, orderBy: { createdAt: "asc" } }));
  expect(log.map((l) => `${l.action} ${l.result}`)).toEqual(["platform.view SUCCESS", "inbox.claim DENIED", "platform.view SUCCESS", "page.open DENIED", "platform.leave SUCCESS"]);
});

it("nobody else can open another business, even with a changed session row", async () => {
  const other = await enterDemo("OWNER", undefined, undefined, { ...request, ip: randomUUID() });
  if (!other.ok) throw new Error(other.error);
  jar.set("__Host-session", other.sessionToken);
  const user = await requireBusinessUser();
  await expect(openBusiness({}, form({ id: demoId }))).rejects.toThrow("redirect:/home");
  expect((await requireBusinessUser()).business.id).toBe(user.business.id);
  await withSystem((tx) => tx.session.update({ where: { id: user.sessionId }, data: { viewBusinessId: demoId } }));
  expect((await requireBusinessUser()).business.id).toBe(user.business.id);
});

it("refuses a role from another business, and closes when a demo ends", async () => {
  const other = await enterDemo("OWNER", undefined, undefined, { ...request, ip: randomUUID() });
  if (!other.ok) throw new Error(other.error);
  const foreign = await withSystem((tx) => tx.role.findFirstOrThrow({ where: { businessId: { not: demoId } } }));
  expect((await openBusiness({}, form({ id: demoId, roleId: foreign.id }))).error).toMatch(/no longer available/);
  await expect(openBusiness({}, form({ id: demoId }))).rejects.toThrow("redirect:/home");
  await withSystem((tx) => tx.business.update({ where: { id: demoId }, data: { expiresAt: new Date(0) } }));
  await expect(requireBusinessUser()).rejects.toThrow("redirect:");
});
