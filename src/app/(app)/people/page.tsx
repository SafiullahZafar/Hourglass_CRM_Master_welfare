import { UserPlus } from "lucide-react";
import type { Metadata } from "next";
import { Filters } from "@/components/form";
import { Avatar, Badge, Card, Empty, LinkButton, PageHeader, Pages, PAGE_SIZE, SafetyBadge, Table, TextLink } from "@/components/ui";
import { formatDate } from "@/lib/dates";
import { NATIONS, SAFETY } from "@/lib/options";
import { caseScope, personScope } from "@/server/app/access";
import { fullName, pageNumber, pickOne, query, type Search } from "@/server/app/queries";
import { can, requirePermission } from "@/server/auth/session";
import { withBusiness } from "@/server/db";

export const metadata: Metadata = { title: "People" };

export default async function PeoplePage({ searchParams }: { searchParams: Search }) {
  const user = await requirePermission("person.view");
  const sp = await searchParams;
  const nation = pickOne(sp.nation, NATIONS), safety = pickOne(sp.safety, SAFETY), page = pageNumber(sp.page);
  return withBusiness(user.business.id, async (tx) => {
    const where = { AND: [personScope(user), { nation, contactSafety: safety }] };
    const total = await tx.person.count({ where });
    const rows = await tx.person.findMany({
      where, orderBy: [{ lastName: "asc" }, { firstName: "asc" }, { id: "asc" }], skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE,
      select: { id: true, firstName: true, lastName: true, alias: true, dob: true, town: true, nation: true, contactSafety: true, participants: { where: { case: caseScope(user) }, select: { caseId: true } } },
    });
    const all = can(user, "case.view_all");
    return (
      <>
        <PageHeader title="People" intro={all ? "Everyone known to the service. Search by name at the top of the page." : "People on the cases assigned to you."}>
          {all && can(user, "person.edit") && <LinkButton href="/people/new"><UserPlus className="size-5" aria-hidden />Add person</LinkButton>}
        </PageHeader>
        <Filters items={[{ name: "nation", label: "Nation", value: nation, options: NATIONS }, { name: "safety", label: "Contact safety", value: safety, options: SAFETY }]} />
        <Card flush>
          <Table caption="People" columns={["Name", { label: "Born", hide: "md" }, { label: "Location", hide: "lg" }, "Contact", { label: "Cases", hide: "md", end: true }]}
            empty={<Empty title="No people match">Clear a filter, or check you have cases assigned.</Empty>}
            rows={rows.map((p) => ({ key: p.id, cells: [
              <span key="n" className="flex items-center gap-3"><span className="hidden sm:block"><Avatar name={fullName(p)} /></span><TextLink href={`/people/${p.id}`} sub={p.alias && `Known as ${p.alias}`}>{fullName(p)}</TextLink></span>,
              p.dob ? formatDate(p.dob) : <span className="text-muted">Not known</span>, [p.town, p.nation].filter(Boolean).join(", ") || <span className="text-muted">Not known</span>,
              <SafetyBadge key="s" value={p.contactSafety} />,
              p.participants.length > 1 ? <Badge key="c" tone="amber">{p.participants.length} cases</Badge> : p.participants.length || <span className="text-muted">None</span>,
            ] }))} />
          <Pages page={page} total={total} href={(p) => `/people${query({ nation, safety, page: p })}`} />
        </Card>
      </>
    );
  });
}
