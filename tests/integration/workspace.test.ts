import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { invoiceTotals } from "@/lib/options";
import { fromLocalInput, toLocalInput } from "@/lib/dates";
import { toCsv } from "@/lib/csv";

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

import { addEmployee, saveRole, updateEmployee } from "@/server/app/actions/admin";
import { addNote, assignOwner, reviewAssessment, reviewClosure, submitAssessment } from "@/server/app/actions/cases";
import { claimItem, logInteraction } from "@/server/app/actions/intake";
import { addBooking, createAgreement, createInvoice, acceptAgreement, issueInvoice, recordPayment } from "@/server/app/actions/operations";
import { caseScope } from "@/server/app/access";
import { activityByDay, caseworkCharts } from "@/server/app/dashboard";
import { suppress } from "@/server/app/reports";
import { searchRecords } from "@/server/app/search";
import { login } from "@/server/auth/service";
import { requireBusinessUser, requirePermission } from "@/server/auth/session";
import { withBusiness, withSystem, type Tx } from "@/server/db";
import { deleteExpiredDemos, enterDemo } from "@/server/demo";
import { createBusiness, request } from "../support/factory";
import { ownerQuery } from "../support/test-db";

type Demo = { id: string; token: string };
async function open(role: string, demo?: Demo): Promise<Demo> {
  const result = await enterDemo(role, demo?.token, undefined, { ...request, ip: `test-${randomUUID()}` });
  if (!result.ok) throw new Error(result.error);
  jar.set("__Host-session", result.sessionToken);
  jar.set("__Host-demo", result.demoToken);
  const user = await requirePermission(...(role === "TRAINING" ? ["training.manage" as const] : role === "ADMIN" ? ["user.manage" as const] : ["report.casework" as const]));
  return { id: user.business.id, token: result.demoToken };
}
const form = (values: Record<string, string | string[]>) => {
  const data = new FormData();
  for (const [k, v] of Object.entries(values)) for (const x of [v].flat()) data.append(k, x);
  return data;
};
const inside = <T,>(demo: Demo, work: (tx: Tx) => Promise<T>) => withBusiness(demo.id, work);
const staff = (demo: Demo, name: string) => inside(demo, (tx) => tx.user.findFirstOrThrow({ where: { name: { startsWith: name } } }));

let one: Demo, two: Demo;
beforeAll(async () => { one = await open("OWNER"); two = await open("OWNER"); }, 60_000);

describe("demo workspaces", () => {
  it("are separate from each other and from real businesses", async () => {
    const real = await createBusiness();
    expect(one.id).not.toBe(two.id);
    const others = await withSystem((tx) => tx.case.findMany({ where: { businessId: two.id }, select: { id: true } }));
    const seen = await inside(one, (tx) => tx.case.findMany());
    expect(seen).toHaveLength(64);
    expect(seen.every((c) => c.businessId === one.id)).toBe(true);
    expect(await inside(one, (tx) => tx.case.findUnique({ where: { id: others[0].id } }))).toBeNull();
    expect((await inside(one, (tx) => tx.person.updateMany({ where: { businessId: { in: [two.id, real.id] } }, data: { firstName: "X" } }))).count).toBe(0);
    await expect(inside(one, (tx) => tx.note.create({ data: { businessId: one.id, caseId: others[0].id, authorId: others[0].id, body: "x" } }))).rejects.toThrow();
  });

  it("an action cannot reach a record in another demo", async () => {
    const target = await inside(two, (tx) => tx.case.findFirstOrThrow({ where: { stage: "ACTIVE" } }));
    await open("OWNER", one);
    expect((await addNote({}, form({ caseId: target.id, body: "Hello" }))).error).toMatch(/not available/);
  });

  it("the same browser returns to the same workspace, and roles open the named person", async () => {
    expect((await open("FRONTLINE", one)).id).toBe(one.id);
    expect((await requirePermission("case.view")).name).toBe("Will Achterberg");
    await open("SPECIALIST", one);
    expect((await requirePermission("case.view")).name).toBe("Vera Lindqvist");
  });

  it("limits new demos per IP but still allows returning", async () => {
    const ip = `limit-${randomUUID()}`;
    const results = [];
    for (let i = 0; i < 4; i++) results.push(await enterDemo("OWNER", undefined, undefined, { ...request, ip }));
    expect(results.map((r) => r.ok)).toEqual([true, true, true, false]);
    expect((await enterDemo("LEAD", one.token, undefined, { ...request, ip })).ok).toBe(true);
  }, 60_000);

  it("ends access at expiry, then deletes everything, and leaves real businesses alone", async () => {
    const real = await createBusiness();
    const demo = await open("OWNER");
    await withSystem((tx) => tx.business.update({ where: { id: demo.id }, data: { expiresAt: new Date(Date.now() - 1000) } }));
    await expect(requirePermission("case.view")).rejects.toThrow("redirect:/demo");
    expect(await deleteExpiredDemos()).toBeGreaterThanOrEqual(1);
    const left = await withSystem(async (tx) => [await tx.person.count({ where: { businessId: demo.id } }), await tx.user.count({ where: { businessId: demo.id } }), await tx.business.count({ where: { id: real.id } })]);
    expect(left).toEqual([0, 0, 1]);
  }, 60_000);

  it("demo accounts cannot use the login page, and unknown roles are refused", async () => {
    const owner = await staff(one, "Olivia");
    expect((await login({ email: owner.email, password: "anything at all" }, request, undefined)).ok).toBe(false);
    expect((await enterDemo("SUPER_ADMIN", one.token, undefined, request)).ok).toBe(false);
  });
});

describe("permissions", () => {
  it("refuses an action the role does not have, and logs it", async () => {
    const target = await inside(one, (tx) => tx.case.findFirstOrThrow({ where: { stage: "CLOSURE_REQUESTED" } }));
    await open("HELPLINE", one);
    expect((await reviewClosure({}, form({ caseId: target.id, decision: "APPROVE" }))).error).toMatch(/permission/);
    expect((await inside(one, (tx) => tx.case.findUniqueOrThrow({ where: { id: target.id } }))).stage).toBe("CLOSURE_REQUESTED");
    expect(await inside(one, (tx) => tx.auditLog.count({ where: { action: "case.close", result: "DENIED" } }))).toBe(1);
  });

  it("hides unassigned cases and people from a caseworker, including in search", async () => {
    await open("FRONTLINE", one);
    const other = await inside(one, (tx) => tx.case.findFirstOrThrow({ where: { owner: { name: "Vikram Osei" } }, include: { participants: { include: { person: true } } } }));
    expect(await searchRecords(other.reference)).toEqual([]);
    expect((await addNote({}, form({ caseId: other.id, body: "Hello" }))).error).toMatch(/not available/);
    await open("REPORTING", one);
    expect(await searchRecords("Reed")).toEqual([]);
  });

  it("nobody can give a permission they do not have, or change their own access", async () => {
    await open("ADMIN", one);
    const lead = await inside(one, (tx) => tx.role.findFirstOrThrow({ where: { code: "LEAD" } }));
    const admin = await staff(one, "Amir");
    const hana = await staff(one, "Hana");
    const values = { name: "New", email: "new@example.org", password: "long enough password" };
    expect((await addEmployee({}, form({ ...values, roleId: lead.id }))).error).toMatch(/do not have yourself/);
    expect((await saveRole({}, form({ name: "Sneaky", "permissions[]": ["user.manage", "case.view_all"] }))).error).toMatch(/do not have yourself/);
    expect((await updateEmployee({}, form({ id: hana.id, name: "Hana", roleId: admin.roleId!, capacity: "18" }))).error).toMatch(/do not have yourself/);
    expect((await updateEmployee({}, form({ id: admin.id, name: "Amir", roleId: lead.id, capacity: "18" }))).error).toMatch(/your own access/);
    expect((await addEmployee({}, form({ ...values, roleId: admin.roleId! }))).ok).toBeTruthy();
    expect(await withSystem((tx) => tx.user.count({ where: { email: "new@example.org" } }))).toBe(0);
  });
});

describe("casework rules", () => {
  it("one enquiry has one owner when two people claim it together", async () => {
    await open("LEAD", one);
    const item = await inside(one, (tx) => tx.inboxItem.findFirstOrThrow({ where: { status: "NEW" } }));
    const results = await Promise.all([1, 2, 3].map(() => claimItem({}, form({ id: item.id }))));
    expect(results.filter((r) => r.ok)).toHaveLength(1);
  });

  it("two assignments at once cannot take the last place", async () => {
    await open("LEAD", one);
    const vera = await staff(one, "Vera");
    const ids = await inside(one, async (tx) => {
      const open = await tx.case.count({ where: { ownerId: vera.id, stage: { in: ["ACTIVE", "CLOSURE_REQUESTED"] } } });
      await tx.user.update({ where: { id: vera.id }, data: { capacity: open + 1 } });
      const ready = await tx.case.findMany({ where: { stage: "WAITING" }, take: 2 });
      await tx.case.updateMany({ where: { id: { in: ready.map((c) => c.id) } }, data: { stage: "READY" } });
      return ready.map((c) => c.id);
    });
    const results = await Promise.all(ids.map((caseId) => assignOwner({}, form({ caseId, officerId: vera.id }))));
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.find((r) => r.error)?.error).toMatch(/Choose someone with space/);
  });

  it("nobody approves their own assessment", async () => {
    await open("LEAD", one);
    const target = await inside(one, (tx) => tx.case.findFirstOrThrow({ where: { stage: "ASSESSMENT" } }));
    const sent = await submitAssessment({}, form({ caseId: target.id, riskLevel: "HIGH", priority: "RED", rationale: "Reason", reviewDate: "2099-01-01", dashScore: "1" }));
    expect(sent.ok).toBeTruthy();
    const item = await inside(one, (tx) => tx.assessment.findFirstOrThrow({ where: { caseId: target.id }, orderBy: { version: "desc" } }));
    // A low score does not change the level the person chose.
    expect(item.riskLevel).toBe("HIGH");
    expect((await reviewAssessment({}, form({ id: item.id, decision: "APPROVED" }))).error).toMatch(/Someone else/);
  });

  it("an advice call saves once, without a case, even if sent twice", async () => {
    await open("HELPLINE", one);
    const before = await inside(one, (tx) => tx.case.count());
    const values = { submissionKey: randomUUID(), channel: "Telephone", direction: "INBOUND", receivedAt: toLocalInput(new Date()), remit: "YES", enquiryType: "General enquiry", domesticAbuse: "UNKNOWN", who: "ANONYMOUS", summary: "Asked about training.", outcome: "INTERACTION_ONLY" };
    for (let i = 0; i < 2; i++) await expect(logInteraction({}, form(values))).rejects.toThrow("redirect:/interactions");
    expect(await inside(one, (tx) => tx.interaction.count({ where: { submissionKey: values.submissionKey } }))).toBe(1);
    expect(await inside(one, (tx) => tx.case.count())).toBe(before);
    expect((await logInteraction({}, form({ ...values, submissionKey: randomUUID(), summary: "" }))).fields?.summary).toBe("This is required");
  });
});

describe("training and money", () => {
  it("eight places at £25 make £200, and £50 paid leaves £150", async () => {
    await open("TRAINING", one);
    const booking = await inside(one, (tx) => tx.booking.findFirstOrThrow({ where: { organisation: "Northfield Learning Group" } }));
    expect((await createAgreement({}, form({ bookingId: booking.id, deliverables: "Training" }))).ok).toBeTruthy();
    const agreement = await inside(one, (tx) => tx.agreement.findFirstOrThrow({ where: { bookingId: booking.id } }));
    await acceptAgreement({}, form({ id: agreement.id }));
    for (let i = 0; i < 2; i++) await expect(createInvoice({}, form({ agreementId: agreement.id }))).rejects.toThrow("redirect:/invoices/");
    const invoices = await inside(one, (tx) => tx.invoice.findMany({ where: { agreementId: agreement.id } }));
    expect(invoices).toHaveLength(1);
    const id = invoices[0].id;
    expect((await issueInvoice({}, form({ id, discountPence: "0", taxPercent: "0", dueAt: "2099-01-01" }))).ok).toBeTruthy();
    expect((await recordPayment({}, form({ id, reference: "A", amountPence: "50" }))).ok).toBeTruthy();
    expect((await recordPayment({}, form({ id, reference: "A", amountPence: "50" }))).error).toMatch(/already exists/);
    expect((await recordPayment({}, form({ id, reference: "B", amountPence: "150.01" }))).error).toMatch(/balance is only £150.00/);
    const saved = await inside(one, (tx) => tx.invoice.findUniqueOrThrow({ where: { id }, include: { payments: true } }));
    expect(invoiceTotals(saved)).toMatchObject({ total: 20000, balance: 15000 });
  });

  it("cannot sell the same seats twice", async () => {
    await open("TRAINING", one);
    const session = await inside(one, (tx) => tx.trainingSession.findFirstOrThrow({ where: { title: "Safeguarding for volunteers" } }));
    const book = () => addBooking({}, form({ sessionId: session.id, organisation: "Group", contactName: "Name", contactEmail: "a@example.org", seats: "20" }));
    expect((await Promise.all([book(), book()])).filter((r) => r.ok)).toHaveLength(1);
  });
});

describe("times and charts", () => {
  it("saves real times, whatever time zone the database server uses", async () => {
    const openedAt = new Date("2027-01-08T23:30:00Z");
    const c = await inside(one, (tx) => tx.case.findFirstOrThrow());
    await inside(one, (tx) => tx.case.update({ where: { id: c.id }, data: { openedAt } }));
    const { rows } = await ownerQuery(`SELECT extract(epoch FROM "openedAt")::float8 AS "seconds" FROM "Case" WHERE "id" = $1`, [c.id]);
    expect(rows[0].seconds * 1000).toBe(openedAt.getTime());
    await inside(one, (tx) => tx.case.update({ where: { id: c.id }, data: { openedAt: c.openedAt } }));
  });

  it("the activity chart adds up to the log, for one business only", async () => {
    const { series } = await inside(one, (tx) => activityByDay(tx));
    const total = series.flatMap((s) => s.values).reduce((a, b) => a + b, 0);
    expect(total).toBeGreaterThan(0);
    expect(total).toBe(await inside(one, (tx) => tx.auditLog.count()));
  });

  it("a caseworker's charts count only the cases they may see", async () => {
    await open("FRONTLINE", one);
    const user = await requireBusinessUser();
    const mine = await inside(one, (tx) => caseworkCharts(tx, user));
    const allowed = await inside(one, (tx) => tx.case.count({ where: { AND: [caseScope(user), { stage: { not: "CLOSED" } }] } }));
    expect(mine.risk.reduce((n, r) => n + r.value, 0)).toBe(allowed);
    expect(allowed).toBeLessThan(await inside(one, (tx) => tx.case.count({ where: { stage: { not: "CLOSED" } } })));
  });
});

describe("small rules", () => {
  it("hides small groups and one more, so the total cannot reveal them", () => {
    const data = [{ label: "a", value: 20 }, { label: "b", value: 7 }, { label: "c", value: 2 }];
    expect(suppress(data).map((d) => d.value)).toEqual([20, null, null]);
  });
  it("makes spreadsheet formulas harmless", () => {
    expect(toCsv([["=1+1", "@x", 'a"b', 3]])).toBe("\uFEFF'=1+1,'@x,\"a\"\"b\",3\r\n");
  });
  it("reads typed times as London time in winter and summer", () => {
    expect(fromLocalInput("2027-01-08T14:30").toISOString()).toBe("2027-01-08T14:30:00.000Z");
    expect(fromLocalInput("2027-07-08T14:30").toISOString()).toBe("2027-07-08T13:30:00.000Z");
  });
});
