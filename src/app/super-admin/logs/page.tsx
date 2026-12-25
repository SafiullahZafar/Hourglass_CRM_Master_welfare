import type { Metadata } from "next";
import { AuditTable } from "@/components/audit-table";
import { Filters } from "@/components/form";
import { Card, PageHeader, Pages, PAGE_SIZE } from "@/components/ui";
import type { Option } from "@/lib/options";
import { pageNumber, pickOne, query, type Search } from "@/server/app/queries";
import { requireSuperAdmin } from "@/server/auth/session";
import { withSystem } from "@/server/db";

export const metadata: Metadata = { title: "Activity log" };
const RESULTS = [["SUCCESS", "Allowed"], ["DENIED", "Refused"]] as const;

export default async function LogsPage({ searchParams }: { searchParams: Search }) {
  await requireSuperAdmin();
  const sp = await searchParams;
  const result = pickOne(sp.result, RESULTS) as "SUCCESS" | "DENIED" | undefined, page = pageNumber(sp.page);
  return withSystem(async (tx) => {
    const businesses = await tx.business.findMany({ select: { id: true, name: true, kind: true }, orderBy: { name: "asc" } });
    const options: Option[] = businesses.map((b) => [b.id, b.name]);
    const business = pickOne(sp.business, options);
    const where = { result, businessId: business };
    const total = await tx.auditLog.count({ where });
    const rows = await tx.auditLog.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "asc" }], skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE });
    const people = await tx.user.findMany({ where: { id: { in: rows.flatMap((r) => r.userId ?? []) } }, select: { id: true, name: true } });
    return (
      <>
        <PageHeader title="Activity log" intro="Every sign-in and action, across all businesses and demos." />
        <Filters items={[{ name: "business", label: "Business", value: business, options }, { name: "result", label: "Result", value: result, options: RESULTS }]} />
        <Card flush><AuditTable rows={rows} names={new Map(people.map((p) => [p.id, p.name]))} place={(r) => businesses.find((b) => b.id === r.businessId)?.name ?? "Platform"} /><Pages page={page} total={total} href={(p) => `/super-admin/logs${query({ business, result, page: p })}`} /></Card>
      </>
    );
  });
}
