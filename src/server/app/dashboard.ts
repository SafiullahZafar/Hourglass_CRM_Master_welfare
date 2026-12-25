import "server-only";
import type { ChartTone, Series, Slice } from "@/components/charts";
import type { Datum } from "@/components/ui";
import { addDays, formatDate, toDateInput } from "@/lib/dates";
import { labelOf, RISKS, STAGES } from "@/lib/options";
import { can, type BusinessUser } from "../auth/session";
import type { Tx } from "../db";
import { caseScope, interactionScope, taskScope } from "./access";
import { tally } from "./reports";

const WEEKS = 8;
const shortDate = (d: Date) => formatDate(d).slice(0, 6);
/** Weekly totals, plus the last four weeks against the four before. */
export type Movement = { weekly: number[]; now: number; before: number };

function movement(dates: (Date | null)[], from: Date): Movement {
  const weekly = Array<number>(WEEKS).fill(0);
  for (const d of dates) {
    const week = d ? Math.floor((d.getTime() - from.getTime()) / (7 * 86_400_000)) : -1;
    if (week >= 0) weekly[Math.min(WEEKS - 1, week)]++;
  }
  const sum = (n: number[]) => n.reduce((a, b) => a + b, 0);
  return { weekly, now: sum(weekly.slice(WEEKS / 2)), before: sum(weekly.slice(0, WEEKS / 2)) };
}

/** Numbers for the home page, limited to the cases this person may see. */
export async function caseworkCharts(tx: Tx, user: BusinessUser) {
  const from = addDays(-7 * WEEKS);
  const interactions = await tx.interaction.findMany({ where: { AND: [interactionScope(user), { receivedAt: { gte: from } }] }, select: { receivedAt: true, channel: true } });
  const cases = await tx.case.findMany({
    where: { AND: [caseScope(user), { OR: [{ stage: { not: "CLOSED" } }, { openedAt: { gte: from } }, { closedAt: { gte: from } }] }] },
    select: { openedAt: true, closedAt: true, stage: true, riskLevel: true, concernType: true },
  });
  const referrals = can(user, "referral.view") ? await tx.referral.findMany({ where: { createdAt: { gte: from }, case: caseScope(user) }, select: { createdAt: true } }) : [];
  const open = cases.filter((c) => c.stage !== "CLOSED");
  const tones: Record<string, ChartTone> = { HIGH: "high", MEDIUM: "medium", STANDARD: "standard" };
  const risk: Slice[] = [
    ...["HIGH", "MEDIUM", "STANDARD"].map((r) => ({ label: labelOf(RISKS, r), value: open.filter((c) => c.riskLevel === r).length, tone: tones[r] })),
    { label: "Not assessed yet", value: open.filter((c) => !c.riskLevel).length, tone: "none" },
  ];
  const talked = movement(interactions.map((i) => i.receivedAt), from), opened = movement(cases.map((c) => c.openedAt), from);
  return {
    talked, opened, closed: movement(cases.map((c) => c.closedAt), from), referred: movement(referrals.map((r) => r.createdAt), from), risk,
    labels: Array.from({ length: WEEKS }, (_, i) => shortDate(addDays(i * 7, from))),
    series: [{ name: "Interactions", tone: "one", values: talked.weekly }, { name: "Cases opened", tone: "two", values: opened.weekly }] satisfies Series[],
    stages: STAGES.filter(([v]) => v !== "CLOSED").map(([v, label]): Datum => ({ label, value: open.filter((c) => c.stage === v).length })),
    concerns: tally(open, (c) => c.concernType),
    channels: tally(interactions, (i) => i.channel),
  };
}

/** Logged actions for each day. Row-level security limits it to one business unless the system scope is on. */
export async function activityByDay(tx: Tx, days = 14) {
  const rows = await tx.$queryRaw<{ day: string; result: string; total: number }[]>`
    SELECT to_char("createdAt" AT TIME ZONE 'Europe/London', 'YYYY-MM-DD') AS "day", "result"::text, count(*)::int AS "total"
    FROM "AuditLog" WHERE "createdAt" >= ${addDays(-days)} GROUP BY 1, 2`;
  const today = new Date(`${toDateInput(new Date())}T12:00:00Z`);
  const dates = Array.from({ length: days }, (_, i) => addDays(i - days + 1, today));
  const values = (result: string) => dates.map((d) => rows.find((r) => r.result === result && r.day === toDateInput(d))?.total ?? 0);
  return {
    labels: dates.map(shortDate),
    series: [{ name: "Allowed", tone: "one", values: values("SUCCESS") }, { name: "Refused", tone: "two", values: values("DENIED") }] satisfies Series[],
  };
}

/** Small numbers beside the menu. */
export async function menuCounts(tx: Tx, user: BusinessUser): Promise<Record<string, { count: number; what: string }>> {
  return {
    ...(can(user, "inbox.view") && { "/inbox": { count: await tx.inboxItem.count({ where: { status: "NEW" } }), what: "new" } }),
    ...(can(user, "task.view") && { "/tasks": { count: await tx.task.count({ where: { AND: [taskScope(user), { status: "OPEN", dueAt: { lt: new Date() } }] } }), what: "overdue" } }),
  };
}
