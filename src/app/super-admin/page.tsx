import { Building2, FlaskConical, LogIn, ShieldAlert, Users } from "lucide-react";
import type { Metadata } from "next";
import { AuditTable } from "@/components/audit-table";
import { Donut, TrendChart } from "@/components/charts";
import { OpenButton } from "@/components/platform";
import { Badge, BarList, Card, Empty, LinkButton, PageHeader, StatGrid, StatTile, Table } from "@/components/ui";
import { auditLabel } from "@/lib/audit-labels";
import { addDays, ago, formatLongDate } from "@/lib/dates";
import { activityByDay } from "@/server/app/dashboard";
import { requireSuperAdmin } from "@/server/auth/session";
import { withSystem } from "@/server/db";

export const metadata: Metadata = { title: "Dashboard" };

export default async function SuperDashboard() {
  await requireSuperAdmin();
  return withSystem(async (tx) => {
    const week = addDays(-7), before = addDays(-14);
    const all = await tx.business.findMany({ where: { OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] }, orderBy: { name: "asc" }, select: { id: true, name: true, kind: true, status: true, _count: { select: { users: true, cases: true, persons: true } }, auditLogs: { orderBy: { createdAt: "desc" }, take: 1, select: { createdAt: true } } } });
    const real = all.filter((b) => b.kind === "REAL");
    const accounts = await tx.user.groupBy({ by: ["type", "status"], where: { business: { kind: "REAL" } }, _count: true });
    const number = (type: string, status: string) => accounts.find((a) => a.type === type && a.status === status)?._count ?? 0;
    const blocked = number("OWNER", "BLOCKED") + number("EMPLOYEE", "BLOCKED");
    const signIn = { action: { in: ["auth.login", "demo.enter"] }, result: "SUCCESS" as const };
    const signIns = await tx.auditLog.count({ where: { ...signIn, createdAt: { gte: week } } });
    const signInsBefore = await tx.auditLog.count({ where: { ...signIn, createdAt: { gte: before, lt: week } } });
    const refused = await tx.auditLog.count({ where: { result: "DENIED", createdAt: { gte: week } } });
    const refusedBefore = await tx.auditLog.count({ where: { result: "DENIED", createdAt: { gte: before, lt: week } } });
    const activity = await activityByDay(tx);
    const actions = await tx.auditLog.groupBy({ by: ["action"], where: { createdAt: { gte: week } }, _count: { _all: true }, orderBy: { _count: { action: "desc" } }, take: 6 });
    const busy = await tx.auditLog.groupBy({ by: ["businessId"], where: { createdAt: { gte: week }, businessId: { not: null } }, _count: { _all: true }, orderBy: { _count: { businessId: "desc" } }, take: 6 });
    const latest = await tx.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 8 });
    const names = await tx.user.findMany({ where: { id: { in: latest.flatMap((r) => r.userId ?? []) } }, select: { id: true, name: true } });
    const nameOf = (id: string | null) => all.find((b) => b.id === id)?.name ?? "Platform";
    return (
      <>
        <PageHeader title="Dashboard" intro={`Every business and open demo in one place. ${formatLongDate(new Date())}.`}><LinkButton href="/super-admin/businesses">Manage businesses</LinkButton></PageHeader>
        <StatGrid>
          <StatTile icon={Building2} label="Active businesses" value={real.filter((b) => b.status === "ACTIVE").length} note={`${real.filter((b) => b.status !== "ACTIVE").length} blocked`} href="/super-admin/businesses" />
          <StatTile icon={Users} label="Accounts" value={accounts.reduce((n, a) => n + a._count, 0)} note={`${blocked} blocked`} href="/super-admin/accounts" tone="blue" />
          <StatTile icon={LogIn} label="Sign-ins, last 7 days" value={signIns} change={{ now: signIns, before: signInsBefore, period: "the 7 days before" }} href="/super-admin/logs" tone="green" />
          <StatTile icon={ShieldAlert} label="Refused, last 7 days" value={refused} change={{ now: refused, before: refusedBefore, period: "the 7 days before" }} href="/super-admin/logs?result=DENIED" tone="amber" />
        </StatGrid>
        <div className="mb-6 grid gap-6 xl:grid-cols-3">
          <Card title="Activity, last 14 days" note="Everything written to the log. A demo's activity goes when the demo is deleted." className="xl:col-span-2"><TrendChart heading="Day" {...activity} /></Card>
          <Card title="Accounts" note="Owners and employees, without demos"><Donut unit="accounts" data={[{ label: "Owners", value: number("OWNER", "ACTIVE"), tone: "one" }, { label: "Employees", value: number("EMPLOYEE", "ACTIVE"), tone: "three" }, { label: "Blocked", value: blocked, tone: "none" }]} /></Card>
        </div>
        <Card flush title="Businesses" note="Open one to see its pages as the owner or any role" action={<LinkButton href="/super-admin/businesses" variant="ghost" small>See all</LinkButton>} className="mb-6">
          <Table caption="Businesses" columns={["Name", { label: "Status", hide: "md" }, { label: "Accounts", hide: "md" }, { label: "People", hide: "lg" }, { label: "Cases", hide: "lg" }, { label: "Last activity", hide: "md" }, { label: "Open", hidden: true, end: true }]} empty={<Empty title="No businesses yet" icon={Building2} />}
            rows={real.slice(0, 8).map((b) => ({ key: b.id, cells: [<span key="n" className="font-semibold">{b.name}</span>, <Badge key="s" tone={b.status === "ACTIVE" ? "green" : "red"}>{b.status === "ACTIVE" ? "Active" : "Blocked"}</Badge>, b._count.users, b._count.persons, b._count.cases, b.auditLogs[0] ? ago(b.auditLogs[0].createdAt) : "None yet", <span key="o" className="flex justify-end"><OpenButton id={b.id} name={b.name} /></span>] }))} />
        </Card>
        <div className="mb-6 grid gap-6 lg:grid-cols-2">
          <Card title="Busiest workspaces" note="Logged actions, last 7 days"><BarList data={busy.map((b) => ({ label: nameOf(b.businessId), value: b._count._all }))} /></Card>
          <Card title="Most common actions" note="Last 7 days"><BarList data={actions.map((a) => ({ label: auditLabel(a.action), value: a._count._all }))} /></Card>
        </div>
        <Card flush title="Latest activity" action={<LinkButton href="/super-admin/logs" variant="ghost" small>Full log</LinkButton>}><AuditTable rows={latest} names={new Map(names.map((p) => [p.id, p.name]))} place={(r) => nameOf(r.businessId)} /></Card>
        <p className="mt-6 flex items-center gap-2 text-muted"><FlaskConical className="size-4" aria-hidden />{all.length - real.length} demos open now.<LinkButton href="/super-admin/demos" variant="ghost" small>See demos</LinkButton></p>
      </>
    );
  });
}
