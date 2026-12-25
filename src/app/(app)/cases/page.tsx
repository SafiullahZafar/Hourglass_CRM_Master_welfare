import type { Metadata } from "next";
import { Filters } from "@/components/form";
import { Card, Empty, PageHeader, Pages, PAGE_SIZE, PriorityBadge, RiskBadge, StageBadge, Table, Tabs, TextLink } from "@/components/ui";
import { ago, daysSince } from "@/lib/dates";
import { CONCERNS, NATIONS, RISKS, STAGES } from "@/lib/options";
import { caseScope } from "@/server/app/access";
import { fullName, pageNumber, pickOne, query, victimName, type Search } from "@/server/app/queries";
import { can, requirePermission } from "@/server/auth/session";
import { withBusiness } from "@/server/db";

export const metadata: Metadata = { title: "Cases" };

export default async function CasesPage({ searchParams }: { searchParams: Search }) {
  const user = await requirePermission("case.view");
  const sp = await searchParams;
  const stage = pickOne(sp.stage, STAGES), risk = pickOne(sp.risk, RISKS), nation = pickOne(sp.nation, NATIONS), concern = pickOne(sp.concern, CONCERNS), page = pageNumber(sp.page);
  const closed = sp.view === "closed" || stage === "CLOSED";
  const view = closed ? "closed" : undefined;
  return withBusiness(user.business.id, async (tx) => {
    const scope = caseScope(user);
    const where = { AND: [scope, { riskLevel: risk, nation, concernType: concern, stage: stage ?? (closed ? "CLOSED" : { not: "CLOSED" }) }] };
    const total = await tx.case.count({ where });
    const openTotal = await tx.case.count({ where: { AND: [scope, { stage: { not: "CLOSED" } }] } });
    const closedTotal = await tx.case.count({ where: { AND: [scope, { stage: "CLOSED" }] } });
    const rows = await tx.case.findMany({ where, orderBy: closed ? [{ closedAt: "desc" }, { id: "asc" }] : [{ openedAt: "desc" }, { id: "asc" }], skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE, include: { participants: victimName, owner: { select: { name: true } } } });
    return (
      <>
        <PageHeader title="Cases" intro={can(user, "case.view_all") ? "Search by reference at the top of the page." : "Cases assigned to you."} />
        <Tabs label="Cases" items={[{ href: "/cases", label: "Open", active: !closed, count: openTotal }, { href: "/cases?view=closed", label: "Closed", active: closed, count: closedTotal }]} />
        <Filters keep={closed ? { view: "closed" } : undefined} items={[...(closed ? [] : [{ name: "stage", label: "Stage", value: stage, options: STAGES.filter(([s]) => s !== "CLOSED") }]), { name: "risk", label: "Risk", value: risk, options: RISKS }, { name: "concern", label: "Concern", value: concern, options: CONCERNS }, { name: "nation", label: "Nation", value: nation, options: NATIONS }]} />
        <Card flush>
          <Table caption="Cases" columns={["Case", { label: "Concern", hide: "lg" }, "Risk", { label: "Priority", hide: "xl" }, { label: "Stage", hide: "md" }, { label: "Owner", hide: "lg" }, { label: "Last contact", hide: "xl", end: true }]}
            empty={<Empty title="No cases match">Clear a filter to see more.</Empty>}
            rows={rows.map((c) => ({ key: c.id, cells: [
              <TextLink key="r" href={`/cases/${c.id}`} sub={c.reference}>{c.participants[0] ? fullName(c.participants[0].person) : "Person not identified"}</TextLink>,
              c.concernType, <RiskBadge key="k" value={c.riskLevel} />, <PriorityBadge key="p" value={c.priority} />, <StageBadge key="s" value={c.stage} />,
              c.owner?.name ?? <span className="text-muted">Nobody yet</span>,
              <span key="l" className="whitespace-nowrap">{ago(c.lastContactAt)}<span className="block text-sm text-muted">open {daysSince(c.openedAt)} days</span></span>,
            ] }))} />
          <Pages page={page} total={total} href={(p) => `/cases${query({ view, stage, risk, concern, nation, page: p })}`} />
        </Card>
      </>
    );
  });
}
