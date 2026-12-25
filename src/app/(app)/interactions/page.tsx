import { ArrowDownLeft, ArrowUpRight } from "lucide-react";
import type { Metadata } from "next";
import { Choose, Filters, FormDialog } from "@/components/form";
import { Badge, Card, Empty, PageHeader, Pages, PAGE_SIZE, Table, TextLink, Two } from "@/components/ui";
import { formatDateTime } from "@/lib/dates";
import { CHANNELS, DIRECTIONS } from "@/lib/options";
import { interactionScope } from "@/server/app/access";
import { linkInteraction } from "@/server/app/actions/intake";
import { fullName, pageNumber, pickOne, query, type Search } from "@/server/app/queries";
import { can, requirePermission } from "@/server/auth/session";
import { withBusiness } from "@/server/db";

export const metadata: Metadata = { title: "Interactions" };
const LINKED = [["NO", "Not linked to a case"], ["YES", "Linked to a case"]] as const;

export default async function InteractionsPage({ searchParams }: { searchParams: Search }) {
  const user = await requirePermission("interaction.view");
  const sp = await searchParams;
  const channel = pickOne(sp.channel, CHANNELS), direction = pickOne(sp.direction, DIRECTIONS), linked = pickOne(sp.linked, LINKED), page = pageNumber(sp.page);
  return withBusiness(user.business.id, async (tx) => {
    const where = { AND: [interactionScope(user), { channel, direction }, linked ? { caseId: linked === "NO" ? null : { not: null } } : {}] };
    const total = await tx.interaction.count({ where });
    const rows = await tx.interaction.findMany({
      where, orderBy: [{ receivedAt: "desc" }, { id: "asc" }], skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE,
      include: { person: { select: { id: true, firstName: true, lastName: true } }, case: { select: { id: true, reference: true } }, handler: { select: { name: true } } },
    });
    const canLink = can(user, "case.view_all") && can(user, "interaction.create");
    const cases = canLink ? await tx.case.findMany({ where: { stage: { not: "CLOSED" } }, select: { id: true, reference: true, concernType: true }, orderBy: { reference: "desc" }, take: 200 }) : [];
    return (
      <>
        <PageHeader title="Interactions" intro="Every call, message and meeting you can see, newest first." />
        <Filters items={[{ name: "channel", label: "Channel", value: channel, options: CHANNELS }, { name: "direction", label: "Direction", value: direction, options: DIRECTIONS }, { name: "linked", label: "Case", value: linked, options: LINKED }]} />
        <Card flush>
          <Table caption="Interactions" columns={["When", { label: "Person", hide: "md" }, "Summary", { label: "Handled by", hide: "xl" }, { label: "Case", end: true }]}
            empty={<Empty title="No interactions match">Clear a filter to see more.</Empty>}
            rows={rows.map((r) => ({ key: r.id, cells: [
              <Two key="w" sub={<span className="inline-flex items-center gap-1">{r.direction === "INBOUND" ? <ArrowDownLeft className="size-3.5" aria-label="Inbound" /> : <ArrowUpRight className="size-3.5" aria-label="Outbound" />}{r.channel}</span>}><span className="whitespace-nowrap">{formatDateTime(r.receivedAt)}</span></Two>,
              r.person ? <TextLink href={`/people/${r.person.id}`}>{fullName(r.person)}</TextLink> : <span className="text-muted">Anonymous</span>,
              <span key="s" className="line-clamp-2 min-w-48 max-w-xl">{r.summary}</span>,
              r.handler.name,
              r.case ? <TextLink href={`/cases/${r.case.id}`}>{r.case.reference}</TextLink> : canLink ? (
                <FormDialog small trigger="Link" title="Link to a case" intro="The original date and time stay the same." action={linkInteraction} submitLabel="Link">
                  <input type="hidden" name="id" value={r.id} /><Choose name="caseId" label="Case" placeholder="Choose a case" options={cases.map((c) => [c.id, `${c.reference}, ${c.concernType.toLowerCase()}`])} />
                </FormDialog>) : <Badge key="b">Not linked</Badge>,
            ] }))} />
          <Pages page={page} total={total} href={(p) => `/interactions${query({ channel, direction, linked, page: p })}`} />
        </Card>
      </>
    );
  });
}
