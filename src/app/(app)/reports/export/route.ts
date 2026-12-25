import type { NextRequest } from "next/server";
import { toCsv } from "@/lib/csv";
import { toDateInput } from "@/lib/dates";
import { NATIONS } from "@/lib/options";
import { pickOne } from "@/server/app/queries";
import { allowedDatasets, buildReports, PERIODS } from "@/server/app/reports";
import { writeAudit } from "@/server/audit";
import { can, requirePermission } from "@/server/auth/session";
import { withBusiness } from "@/server/db";
import { getRequestInfo } from "@/server/request";

/** Totals only: the same numbers as the page, with no names, references or notes. */
export async function GET(request: NextRequest) {
  const user = await requirePermission("report.export");
  const params = request.nextUrl.searchParams;
  const datasets = allowedDatasets(user);
  const dataset = datasets.find(([d]) => d === params.get("set"))?.[0];
  if (!dataset || !can(user, `report.${dataset}`)) return new Response("Not available", { status: 404 });
  const days = Number(pickOne(params.get("days") ?? undefined, PERIODS) ?? 90);
  const nation = dataset === "casework" ? pickOne(params.get("nation") ?? undefined, NATIONS) : undefined;
  const info = await getRequestInfo();
  const csv = await withBusiness(user.business.id, async (tx) => {
    const { kpis, reports } = await buildReports(tx, user, dataset, days, nation);
    await writeAudit(tx, info, { businessId: user.business.id, userId: user.actorId, action: "report.export", result: "SUCCESS" });
    return toCsv([["Report", "Group", "Value"], ...kpis.map((k) => ["Totals", k.label, k.value]), ...reports.flatMap((r) => r.data.map((d) => [r.title, d.label, d.value ?? "Group too small"]))]);
  });
  return new Response(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="hourglass-${dataset}-${toDateInput(new Date())}.csv"`, "Cache-Control": "private, no-store" } });
}
