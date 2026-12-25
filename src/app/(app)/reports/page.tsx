import { BarChart3, Download } from "lucide-react";
import type { Metadata } from "next";
import { Filters } from "@/components/form";
import { BarList, button, Card, ColumnChart, Notice, PageHeader, StatGrid, StatTile, Tabs } from "@/components/ui";
import { formatDateTime } from "@/lib/dates";
import { NATIONS } from "@/lib/options";
import { pickOne, query, type Search } from "@/server/app/queries";
import { allowedDatasets, buildReports, PERIODS } from "@/server/app/reports";
import { can, requirePermission } from "@/server/auth/session";
import { withBusiness } from "@/server/db";

export const metadata: Metadata = { title: "Reports" };

export default async function ReportsPage({ searchParams }: { searchParams: Search }) {
  const user = await requirePermission("report.casework", "report.training", "report.system");
  const sp = await searchParams;
  const datasets = allowedDatasets(user);
  const dataset = pickOne(sp.set, datasets) as (typeof datasets)[number][0] | undefined ?? datasets[0][0];
  const days = pickOne(sp.days, PERIODS) ?? "90";
  const nation = dataset === "casework" ? pickOne(sp.nation, NATIONS) : undefined;
  return withBusiness(user.business.id, async (tx) => {
    const { kpis, reports } = await buildReports(tx, user, dataset, Number(days), nation);
    const mine = dataset === "casework" && can(user, "case.view") && !can(user, "case.view_all");
    return (
      <>
        <PageHeader title="Reports" intro={`${mine ? "Your own cases only. " : ""}Counted from live records at ${formatDateTime(new Date())}.`}>
          {can(user, "report.export") && <a href={`/reports/export${query({ set: dataset, days, nation })}`} className={button("secondary")} download><Download className="size-4" aria-hidden />Download CSV</a>}
        </PageHeader>
        {datasets.length > 1 && <Tabs label="Report area" items={datasets.map(([v, label]) => ({ href: `/reports?set=${v}`, label, active: v === dataset }))} />}
        <Filters keep={{ set: dataset }} items={[{ name: "days", label: "Period", value: days, options: PERIODS, required: true }, ...(dataset === "casework" ? [{ name: "nation", label: "Nation", value: nation, options: NATIONS }] : [])]} />
        {dataset === "casework" && !can(user, "case.view") && <Notice title="Small groups are hidden">Any group with fewer than five people shows as too small, so nobody can be identified.</Notice>}
        <StatGrid>{kpis.map((k) => <StatTile key={k.label} icon={BarChart3} label={k.label} value={k.value} />)}</StatGrid>
        <div className="grid gap-6 lg:grid-cols-2">
          {reports.map((r) => <Card key={r.key} title={r.title} note={r.note} className={r.kind === "columns" ? "lg:col-span-2" : ""}>{r.kind === "columns" ? <ColumnChart data={r.data} unit={r.unit} /> : <BarList data={r.data} max={r.key === "outcomes" ? 5 : undefined} />}</Card>)}
        </div>
      </>
    );
  });
}
