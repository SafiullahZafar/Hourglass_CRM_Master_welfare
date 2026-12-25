import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { formatDate } from "@/lib/dates";
import { invoiceTotals, labelOf, money, RISKS, STAGES } from "@/lib/options";
import type { Datum } from "@/components/ui";
import { can, type BusinessUser } from "../auth/session";
import type { Tx } from "../db";
import { caseScope, interactionScope } from "./access";

export type Report = { key: string; title: string; note: string; kind: "bars" | "columns"; unit: string; data: Datum[] };
export type Kpi = { label: string; value: string };
export type Dataset = "casework" | "training" | "system";
export const DATASETS = [["casework", "Casework"], ["training", "Training and finance"], ["system", "System"]] as const;
export const PERIODS = [["30", "Last 30 days"], ["90", "Last 90 days"], ["365", "Last 12 months"]] as const;
export const allowedDatasets = (user: BusinessUser) => DATASETS.filter(([d]) => can(user, `report.${d}`));

const SMALL = 5;
/** Hides groups under five. If only one is hidden, the next smallest goes too, or the total would reveal it. */
export function suppress(data: Datum[]): Datum[] {
  const small = data.filter((d) => d.value !== null && d.value > 0 && d.value < SMALL);
  if (!small.length) return data;
  const hidden = new Set(small);
  if (small.length === 1) {
    const next = data.filter((d) => d.value !== null && d.value >= SMALL).sort((a, b) => a.value! - b.value!)[0];
    if (next) hidden.add(next);
  }
  return data.map((d) => (hidden.has(d) ? { ...d, value: null } : d));
}

export const tally = <T,>(rows: T[], key: (row: T) => string | null): Datum[] => {
  const totals = new Map<string, number>();
  for (const row of rows) totals.set(key(row) ?? "Not recorded", (totals.get(key(row) ?? "Not recorded") ?? 0) + 1);
  return [...totals].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
};
const average = (n: number[]) => (n.length ? n.reduce((a, b) => a + b, 0) / n.length : 0);

export async function buildReports(tx: Tx, user: BusinessUser, dataset: Dataset, days: number, nation?: string): Promise<{ kpis: Kpi[]; reports: Report[] }> {
  const from = new Date(Date.now() - days * 86_400_000);
  if (dataset === "training") return training(tx, from);
  if (dataset === "system") return system(tx, from);

  // Someone without case access gets service totals only, with small groups hidden.
  const totalsOnly = !can(user, "case.view");
  const place = nation ? { nation } : {};
  const caseWhere: Prisma.CaseWhereInput = { AND: [totalsOnly ? {} : caseScope(user), place] };
  const talkWhere: Prisma.InteractionWhereInput = { AND: [totalsOnly ? {} : interactionScope(user), place, { receivedAt: { gte: from } }] };
  const interactions = await tx.interaction.findMany({ where: talkWhere, select: { channel: true, receivedAt: true, nation: true } });
  const opened = await tx.case.findMany({ where: { AND: [caseWhere, { openedAt: { gte: from } }] }, select: { concernType: true, nation: true, riskLevel: true } });
  const current = await tx.case.findMany({ where: { AND: [caseWhere, { stage: { not: "CLOSED" } }] }, select: { stage: true } });
  const closed = await tx.case.findMany({ where: { AND: [caseWhere, { closedAt: { gte: from } }] }, select: { outcomes: { select: { phase: true, safety: true, confidence: true, support: true } } } });
  const pairs = closed.map((c) => [c.outcomes.find((o) => o.phase === "INITIAL"), c.outcomes.find((o) => o.phase === "FINAL")] as const).filter(([a, b]) => a && b);

  const weeks = Math.min(12, Math.ceil(days / 7));
  const step = days / weeks;
  const trend = Array.from({ length: weeks }, (_, i) => {
    const start = new Date(from.getTime() + i * step * 86_400_000), end = new Date(start.getTime() + step * 86_400_000);
    return { label: formatDate(start).slice(0, 6), value: interactions.filter((x) => x.receivedAt >= start && (x.receivedAt < end || i === weeks - 1)).length };
  });
  const guard = (data: Datum[]) => (totalsOnly ? suppress(data) : data);
  const kpi = (n: number) => (totalsOnly && n > 0 && n < SMALL ? "Too small" : String(n));
  const outcome = (phase: 0 | 1, field: "safety" | "confidence" | "support") => Number(average(pairs.map((p) => p[phase]![field])).toFixed(1));
  const showPairs = pairs.length >= (totalsOnly ? SMALL : 1);
  return {
    kpis: [
      { label: "Interactions", value: kpi(interactions.length) }, { label: "Cases opened", value: kpi(opened.length) },
      { label: "Open cases now", value: kpi(current.length) }, { label: "Cases closed", value: kpi(closed.length) },
    ],
    reports: [
      { key: "trend", title: "Interactions over time", note: `Each column covers about ${Math.round(step)} days`, kind: "columns", unit: "interactions", data: guard(trend) },
      { key: "channel", title: "Interactions by channel", note: "How people got in touch", kind: "bars", unit: "interactions", data: guard(tally(interactions, (i) => i.channel)) },
      { key: "concern", title: "Cases opened by concern", note: "Each case is counted once", kind: "bars", unit: "cases", data: guard(tally(opened, (c) => c.concernType)) },
      { key: "nation", title: "Cases opened by nation", note: "Where the person lives", kind: "bars", unit: "cases", data: guard(tally(opened, (c) => c.nation)) },
      { key: "risk", title: "Cases opened by risk", note: "Risk level approved by a person", kind: "bars", unit: "cases", data: guard(tally(opened, (c) => (c.riskLevel ? labelOf(RISKS, c.riskLevel) : "Not assessed yet"))) },
      { key: "stage", title: "Open cases by stage", note: "Right now, whatever the period", kind: "bars", unit: "cases", data: guard(tally(current, (c) => labelOf(STAGES, c.stage))) },
      { key: "outcomes", title: "Average outcome scores, 1 to 5", note: showPairs ? `${pairs.length} closed cases with answers at both start and end` : "Not enough closed cases with answers at both start and end", kind: "bars", unit: "average",
        data: showPairs ? (["safety", "confidence", "support"] as const).flatMap((f) => [{ label: `${f[0].toUpperCase()}${f.slice(1)}, at the start`, value: outcome(0, f) }, { label: `${f[0].toUpperCase()}${f.slice(1)}, at the end`, value: outcome(1, f) }]) : [] },
    ],
  };
}

async function training(tx: Tx, from: Date) {
  const bookings = await tx.booking.findMany({ where: { createdAt: { gte: from } }, include: { session: { select: { title: true } } } });
  const invoices = (await tx.invoice.findMany({ where: { status: "ISSUED", issuedAt: { gte: from } }, include: { payments: true } })).map((i) => ({ ...i, ...invoiceTotals(i) }));
  const resources = await tx.resourceEntry.groupBy({ by: ["resource"], where: { createdAt: { gte: from } }, _sum: { change: true } });
  const activities = await tx.activity.findMany({ where: { startsAt: { gte: from, lte: new Date() } }, orderBy: { startsAt: "asc" } });
  const seats = new Map<string, number>();
  for (const b of bookings.filter((x) => x.status === "CONFIRMED")) seats.set(b.session.title, (seats.get(b.session.title) ?? 0) + b.seats);
  const total = (key: "total" | "paid" | "balance") => invoices.reduce((n, i) => n + i[key], 0);
  return {
    kpis: [
      { label: "Confirmed seats", value: String([...seats.values()].reduce((a, b) => a + b, 0)) }, { label: "Invoiced", value: money(total("total")) },
      { label: "Paid", value: money(total("paid")) }, { label: "Still owed", value: money(total("balance")) },
    ],
    reports: [
      { key: "seats", title: "Confirmed seats by session", note: "Waiting list not included", kind: "bars", unit: "seats", data: [...seats].map(([label, value]) => ({ label, value })) },
      { key: "resources", title: "Resources given out", note: "After corrections", kind: "bars", unit: "items", data: resources.map((r) => ({ label: r.resource, value: r._sum.change ?? 0 })) },
      { key: "attendees", title: "People reached at events", note: "Events that have already happened", kind: "bars", unit: "people", data: activities.map((a) => ({ label: a.title, value: a.attendees })) },
    ] satisfies Report[],
  };
}

async function system(tx: Tx, from: Date) {
  const users = await tx.user.findMany({ select: { status: true, type: true, role: { select: { name: true } } } });
  const runs = await tx.connectorRun.findMany({ where: { createdAt: { gte: from } }, select: { connector: true, status: true } });
  const denied = await tx.auditLog.count({ where: { result: "DENIED", createdAt: { gte: from } } });
  const logins = await tx.auditLog.count({ where: { action: { in: ["auth.login", "demo.enter"] }, result: "SUCCESS", createdAt: { gte: from } } });
  return {
    kpis: [
      { label: "Active accounts", value: String(users.filter((u) => u.status === "ACTIVE").length) }, { label: "Sign-ins", value: String(logins) },
      { label: "Refused actions", value: String(denied) }, { label: "Connection errors", value: String(runs.filter((r) => r.status === "FAILED").length) },
    ],
    reports: [
      { key: "roles", title: "Accounts by role", note: "Active and blocked", kind: "bars", unit: "accounts", data: tally(users, (u) => (u.type === "OWNER" ? "Owner" : (u.role?.name ?? "No role"))) },
      { key: "runs", title: "Connection runs", note: "Practice runs only", kind: "bars", unit: "runs", data: tally(runs, (r) => r.connector) },
    ] satisfies Report[],
  };
}
