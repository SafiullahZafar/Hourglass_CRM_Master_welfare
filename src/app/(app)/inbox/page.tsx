import { Moon, PhoneCall } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, Area, Choose, Filters, FormDialog } from "@/components/form";
import { Badge, Card, Details, Empty, LinkButton, PageHeader, PriorityBadge, Tabs } from "@/components/ui";
import { ago, formatDateTime } from "@/lib/dates";
import { CHANNELS, PRIORITIES } from "@/lib/options";
import { claimItem, markDuplicate, releaseItem, simulateCall } from "@/server/app/actions/intake";
import { isUuid, pickOne, query, type Search } from "@/server/app/queries";
import { can, requirePermission } from "@/server/auth/session";
import { withBusiness } from "@/server/db";

export const metadata: Metadata = { title: "Inbox" };
const STATUSES = [["NEW", "New"], ["CLAIMED", "Claimed"], ["LOGGED", "Logged"], ["DUPLICATE", "Duplicates"]] as const;

export default async function InboxPage({ searchParams }: { searchParams: Search }) {
  const user = await requirePermission("inbox.view");
  const sp = await searchParams;
  const channel = pickOne(sp.channel, CHANNELS), priority = pickOne(sp.priority, PRIORITIES);
  const wanted = typeof sp.item === "string" && isUuid(sp.item) ? sp.item : undefined;
  return withBusiness(user.business.id, async (tx) => {
    const linked = wanted ? await tx.inboxItem.findUnique({ where: { id: wanted } }) : null;
    const status = linked?.status ?? pickOne(sp.status, STATUSES) ?? "NEW";
    const rows = await tx.inboxItem.findMany({ where: { status, channel, priority }, orderBy: { receivedAt: status === "NEW" ? "asc" : "desc" }, take: 100, include: { claimedBy: { select: { name: true } }, duplicateOf: { select: { subject: true } } } });
    const order = ["RED", "AMBER", "GREEN"];
    rows.sort((a, b) => order.indexOf(a.priority) - order.indexOf(b.priority));
    const counts = await tx.inboxItem.groupBy({ by: ["status"], _count: true });
    const selected = rows.find((r) => r.id === wanted) ?? rows[0];
    const originals = selected && can(user, "inbox.manage") ? await tx.inboxItem.findMany({ where: { id: { not: selected.id }, status: { not: "DUPLICATE" } }, select: { id: true, subject: true, receivedAt: true }, orderBy: { receivedAt: "desc" }, take: 50 }) : [];
    const mine = selected?.claimedById === user.id;
    return (
      <>
        <PageHeader title="Inbox" intro="Calls, messages and referrals waiting for an adviser. Urgent first, then oldest.">
          {can(user, "inbox.manage") && <ActionForm action={simulateCall} variant="secondary" className="" submitLabel={<><PhoneCall className="size-4" aria-hidden />Add a practice call</>} />}
        </PageHeader>
        <Tabs label="Inbox status" items={STATUSES.map(([v, label]) => ({ href: `/inbox?status=${v}`, label, active: status === v, count: counts.find((c) => c.status === v)?._count ?? 0 }))} />
        <Filters keep={{ status }} items={[{ name: "channel", label: "Channel", value: channel, options: CHANNELS }, { name: "priority", label: "Priority", value: priority, options: PRIORITIES }]} />
        {!selected ? <Card><Empty title="No enquiries here">Try another tab or clear the filters.</Empty></Card> : (
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
            <Card flush className={wanted ? "max-lg:order-2" : ""}>
              <ul className="max-h-[42rem] overflow-y-auto">
                {rows.map((r) => (
                  <li key={r.id} className="border-b border-line last:border-0">
                    <Link href={`/inbox${query({ status, channel, priority, item: r.id })}`} scroll={false} aria-current={r.id === selected.id ? "true" : undefined}
                      className={`block border-l-4 px-4 py-3.5 transition-colors ${r.id === selected.id ? "border-brand bg-brand-soft/60" : "border-transparent hover:bg-zinc-50"}`}>
                      <span className="flex items-start justify-between gap-3"><span className="font-semibold">{r.subject}</span><PriorityBadge value={r.priority} /></span>
                      <span className="mt-1 flex items-center gap-2 text-sm text-muted">{r.outOfHours && <Moon className="size-3.5" aria-label="Out of hours" />}{r.channel}, {r.sender}, {ago(r.receivedAt)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
            <Card title={selected.subject} note={`${selected.channel} from ${selected.sender}`} action={<PriorityBadge value={selected.priority} />}>
              <p className="mb-6 text-lg leading-relaxed">{selected.summary}</p>
              <Details items={[["Received", formatDateTime(selected.receivedAt)], ["Out of hours", selected.outOfHours ? "Yes" : "No"], ["Handled by", selected.claimedBy?.name ?? "Nobody yet"], ["Status", <Badge key="s" tone="blue">{STATUSES.find(([v]) => v === selected.status)?.[1]}</Badge>],
                ...(selected.duplicateOf ? [["Duplicate of", selected.duplicateOf.subject] as [string, string]] : []), ...(selected.reason ? [["Reason", selected.reason] as [string, string]] : [])]} />
              {["NEW", "CLAIMED"].includes(selected.status) && (
                <div className="mt-6 flex flex-wrap gap-2 border-t border-line pt-5">
                  {selected.status === "NEW" && can(user, "inbox.claim") && <ActionForm action={claimItem} submitLabel="Claim this enquiry" className="space-y-3"><input type="hidden" name="id" value={selected.id} /></ActionForm>}
                  {mine && can(user, "interaction.create") && <LinkButton href={`/interactions/new?item=${selected.id}`}>Log interaction</LinkButton>}
                  {selected.status === "CLAIMED" && can(user, "inbox.manage") && <FormDialog trigger="Release" title="Release this enquiry" action={releaseItem} submitLabel="Release"><input type="hidden" name="id" value={selected.id} /><Area name="reason" label="Reason" maxLength={500} /></FormDialog>}
                  {can(user, "inbox.manage") && originals.length > 0 && (
                    <FormDialog trigger="Mark as duplicate" title="Mark as a duplicate" action={markDuplicate} submitLabel="Mark as duplicate">
                      <input type="hidden" name="id" value={selected.id} />
                      <Choose name="originalId" label="Original enquiry" placeholder="Choose the original" options={originals.map((o) => [o.id, `${o.subject}, ${formatDateTime(o.receivedAt)}`])} />
                      <Area name="reason" label="Why is it a duplicate?" maxLength={500} />
                    </FormDialog>
                  )}
                </div>
              )}
              {selected.status === "CLAIMED" && !mine && <p className="mt-4 text-muted">{selected.claimedBy?.name} is dealing with this enquiry.</p>}
            </Card>
          </div>
        )}
      </>
    );
  });
}
