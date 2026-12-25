import type { Metadata } from "next";
import { Choose, FormDialog } from "@/components/form";
import { Badge, Card, Empty, LinkButton, Meter, PageHeader, PriorityBadge, StageBadge, Table, Tabs, TextLink, Two } from "@/components/ui";
import { UpdateReferral } from "@/components/work-dialogs";
import { daysSince, formatDate } from "@/lib/dates";
import { labelOf, REFERRAL_STATUSES } from "@/lib/options";
import { caseScope } from "@/server/app/access";
import { allocateAssessor, assignOwner } from "@/server/app/actions/cases";
import { fullName, officerOptions, officers, victimName, type Search } from "@/server/app/queries";
import { can, requirePermission } from "@/server/auth/session";
import { withBusiness } from "@/server/db";

export const metadata: Metadata = { title: "Referrals" };
const TABS = [["INTERNAL", "Waiting list"], ["ADULT_SAFEGUARDING", "Adult safeguarding"], ["MARAC", "MARAC"], ["OUTGOING", "Other agencies"]] as const;

export default async function ReferralsPage({ searchParams }: { searchParams: Search }) {
  const user = await requirePermission("referral.view");
  const sp = await searchParams;
  const tab = TABS.find(([t]) => t === sp.tab)?.[0] ?? "INTERNAL";
  return withBusiness(user.business.id, async (tx) => {
    const allocate = can(user, "referral.allocate");
    const open = { status: { notIn: ["DONE", "DECLINED", "COMPLETE"] }, case: caseScope(user) };
    const counts = await tx.referral.groupBy({ by: ["type"], where: open, _count: true });
    const rows = await tx.referral.findMany({ where: { type: tab, ...(tab === "INTERNAL" ? open : { case: caseScope(user) }) }, orderBy: { createdAt: "asc" }, take: 200, include: { agency: { select: { name: true } }, case: { select: { id: true, reference: true, stage: true, assessor: { select: { name: true } }, participants: victimName } } } });
    const team = allocate ? await officers(tx) : [];
    const name = (r: (typeof rows)[number]) => (r.case.participants[0] ? fullName(r.case.participants[0].person) : "Person not identified");
    return (
      <>
        <PageHeader title="Referrals" intro={tab === "INTERNAL" ? "Cases on their way from first concern to a caseworker, longest wait first." : "Kept as a record. The system does not send anything to other organisations."} />
        <Tabs label="Referral type" items={TABS.map(([t, label]) => ({ href: `/referrals?tab=${t}`, label, active: tab === t, count: counts.find((c) => c.type === t)?._count ?? 0 }))} />
        <div className={tab === "INTERNAL" && allocate ? "grid items-start gap-6 xl:grid-cols-[1fr_20rem]" : ""}>
          <Card flush>
            {tab === "INTERNAL" ? (
              <Table caption="Waiting list" columns={["Case", { label: "Priority", hide: "md" }, "Stage", { label: "Waiting", hide: "lg" }, { label: "Next step", end: true }]} empty={<Empty title="Nobody is waiting" />}
                rows={rows.map((r) => ({ key: r.id, cells: [
                  <TextLink key="c" href={`/cases/${r.case.id}`} sub={r.case.reference}>{name(r)}</TextLink>, <PriorityBadge key="p" value={r.priority} />,
                  <span key="s"><StageBadge value={r.case.stage} />{r.case.assessor && can(user, "case.detail") && <span className="mt-1 block text-sm text-muted">{r.case.assessor.name}</span>}</span>, `${daysSince(r.createdAt)} days`,
                  allocate && r.status === "WAITING" ? <FormDialog key="a" small triggerVariant="primary" trigger="Choose assessor" title={`Assessor for ${r.case.reference}`} action={allocateAssessor} submitLabel="Give assessment"><input type="hidden" name="caseId" value={r.case.id} /><Choose name="officerId" label="Assessor" placeholder="Choose a caseworker" options={officerOptions(team)} /></FormDialog>
                    : allocate && r.status === "READY" ? <FormDialog key="o" small triggerVariant="primary" trigger="Assign case" title={`Assign ${r.case.reference}`} action={assignOwner} submitLabel="Assign case"><input type="hidden" name="caseId" value={r.case.id} /><Choose name="officerId" label="Caseworker" placeholder="Choose a caseworker" options={officerOptions(team)} hint="Someone who is full cannot take another case." /></FormDialog>
                    : <LinkButton key="v" small variant="secondary" href={r.status === "REVIEW" && allocate ? `/cases/${r.case.id}/risk` : `/cases/${r.case.id}`}>{r.status === "REVIEW" && allocate ? "Review" : "Open"}</LinkButton>,
                ] }))} />
            ) : (
              <Table caption="Referrals" columns={["Case", { label: "Agency", hide: "md" }, "Status", { label: "Reply due", hide: "lg" }, { label: "Change", hidden: true, end: true }]} empty={<Empty title="No referrals of this type">Record one from a case, on the Referrals tab.</Empty>}
                rows={rows.map((r) => ({ key: r.id, cells: [
                  <TextLink key="c" href={`/cases/${r.case.id}?tab=referrals`} sub={r.case.reference}>{name(r)}</TextLink>, r.agency?.name ?? "Not named", <Two key="s" sub={r.outcome}>{labelOf(REFERRAL_STATUSES, r.status)}</Two>,
                  <span key="d">{formatDate(r.dueAt)}{r.dueAt && r.dueAt < new Date() && r.status === "SENT" && <span className="mt-1 block"><Badge tone="red">Overdue</Badge></span>}</span>, can(user, "referral.create") ? <UpdateReferral key="u" id={r.id} status={r.status} outcome={r.outcome} /> : "",
                ] }))} />
            )}
          </Card>
          {tab === "INTERNAL" && allocate && <Card title="Who has space"><ul className="space-y-4">{team.map((o) => <li key={o.id}><p className="mb-1 font-semibold">{o.name}</p><Meter value={o.open} max={o.capacity} label={`${o.open} of ${o.capacity} cases`} /></li>)}</ul></Card>}
        </div>
      </>
    );
  });
}
