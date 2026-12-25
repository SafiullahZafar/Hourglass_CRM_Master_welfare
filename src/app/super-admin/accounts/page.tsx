import type { Metadata } from "next";
import { Filters } from "@/components/form";
import { Badge, Card, Empty, PageHeader, Pages, PAGE_SIZE, Table, Two } from "@/components/ui";
import { formatDateTime } from "@/lib/dates";
import type { Option } from "@/lib/options";
import { pageNumber, pickOne, query, type Search } from "@/server/app/queries";
import { requireSuperAdmin } from "@/server/auth/session";
import { withSystem } from "@/server/db";

export const metadata: Metadata = { title: "Accounts" };
const TYPES = [["OWNER", "Owner"], ["EMPLOYEE", "Employee"]] as const;
const STATUSES = [["ACTIVE", "Active"], ["BLOCKED", "Blocked"]] as const;

export default async function AccountsPage({ searchParams }: { searchParams: Search }) {
  await requireSuperAdmin();
  const sp = await searchParams;
  const type = pickOne(sp.type, TYPES) as "OWNER" | "EMPLOYEE" | undefined, status = pickOne(sp.status, STATUSES) as "ACTIVE" | "BLOCKED" | undefined, page = pageNumber(sp.page);
  return withSystem(async (tx) => {
    const options: Option[] = (await tx.business.findMany({ where: { kind: "REAL" }, orderBy: { name: "asc" }, select: { id: true, name: true } })).map((b) => [b.id, b.name]);
    const business = pickOne(sp.business, options);
    const where = { type, status, businessId: business, business: { kind: "REAL" as const } };
    const total = await tx.user.count({ where });
    const people = await tx.user.findMany({ where, orderBy: [{ name: "asc" }, { id: "asc" }], skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE, select: { id: true, name: true, email: true, type: true, status: true, lastLoginAt: true, business: { select: { name: true } }, role: { select: { name: true } } } });
    return (
      <>
        <PageHeader title="Accounts" intro="Everyone who can sign in to a business. Owners manage their own employees." />
        <Filters items={[{ name: "business", label: "Business", value: business, options }, { name: "type", label: "Type", value: type, options: TYPES }, { name: "status", label: "Status", value: status, options: STATUSES }]} />
        <Card flush>
          <Table caption="Accounts" columns={["Name", { label: "Business", hide: "md" }, "Role", "Status", { label: "Last sign-in", hide: "lg" }]} empty={<Empty title="No accounts match" />}
            rows={people.map((p) => ({ key: p.id, cells: [<Two key="n" sub={<span className="break-all">{p.email}</span>}>{p.name}</Two>, p.business!.name, p.type === "OWNER" ? "Owner" : (p.role?.name ?? "No role yet"), <Badge key="s" tone={p.status === "ACTIVE" ? "green" : "red"}>{p.status === "ACTIVE" ? "Active" : "Blocked"}</Badge>, p.lastLoginAt ? formatDateTime(p.lastLoginAt) : "Never"] }))} />
          <Pages page={page} total={total} href={(p) => `/super-admin/accounts${query({ business, type, status, page: p })}`} />
        </Card>
      </>
    );
  });
}
