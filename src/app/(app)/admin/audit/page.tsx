import type { Metadata } from "next";
import { AuditTable } from "@/components/audit-table";
import { Filters } from "@/components/form";
import { Card, PageHeader, Pages, PAGE_SIZE } from "@/components/ui";
import { pageNumber, pickOne, query, type Search } from "@/server/app/queries";
import { requirePermission } from "@/server/auth/session";
import { withBusiness, withSystem } from "@/server/db";

export const metadata: Metadata = { title: "Activity log" };
const RESULTS = [["SUCCESS", "Allowed"], ["DENIED", "Refused"]] as const;
const AREAS = [["auth", "Sign-in"], ["person", "People"], ["case", "Cases"], ["interaction", "Interactions"], ["assessment", "Risk"], ["referral", "Referrals"], ["task", "Tasks"], ["inbox", "Inbox"], ["invoice", "Invoices"], ["user", "Employees"], ["role", "Roles"], ["report", "Reports"], ["page", "Pages"], ["platform", "Software owner"]] as const;

export default async function AuditPage({ searchParams }: { searchParams: Search }) {
  const user = await requirePermission("audit.view");
  const sp = await searchParams;
  const result = pickOne(sp.result, RESULTS) as "SUCCESS" | "DENIED" | undefined, area = pickOne(sp.area, AREAS), page = pageNumber(sp.page);
  const platform = await withSystem((tx) => tx.user.findMany({ where: { type: "SUPER_ADMIN" }, select: { id: true } }));
  return withBusiness(user.business.id, async (tx) => {
    const people = await tx.user.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } });
    const who = pickOne(sp.who, people.map((p) => [p.id, p.name]));
    const where = { result, userId: who, ...(area ? { action: { startsWith: `${area}.` } } : {}) };
    const total = await tx.auditLog.count({ where });
    const rows = await tx.auditLog.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "asc" }], skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE });
    return (
      <>
        <PageHeader title="Activity log" intro="Who did what, and when. Notes, names of service users and passwords are never written here." />
        <Filters items={[{ name: "who", label: "Person", value: who, options: people.map((p) => [p.id, p.name]) }, { name: "area", label: "Area", value: area, options: AREAS }, { name: "result", label: "Result", value: result, options: RESULTS }]} />
        <Card flush><AuditTable rows={rows} names={new Map([...platform.map((p) => [p.id, "Software owner"] as const), ...people.map((p) => [p.id, p.name] as const)])} /><Pages page={page} total={total} href={(p) => `/admin/audit${query({ who, area, result, page: p })}`} /></Card>
      </>
    );
  });
}
