import type { Metadata } from "next";
import { Area, Choose, FormDialog } from "@/components/form";
import { Avatar, Badge, Card, Empty, Meter, PageHeader, Table, TextLink } from "@/components/ui";
import { daysSince } from "@/lib/dates";
import { OPEN_STAGES } from "@/server/app/access";
import { transferCase } from "@/server/app/actions/cases";
import { fullName, officerOptions, officers, victimName } from "@/server/app/queries";
import { can, requirePermission } from "@/server/auth/session";
import { withBusiness } from "@/server/db";

export const metadata: Metadata = { title: "Team workload" };

export default async function WorkloadPage() {
  const user = await requirePermission("workload.view");
  return withBusiness(user.business.id, async (tx) => {
    const team = await officers(tx);
    const ids = team.map((t) => t.id);
    const cases = await tx.case.findMany({ where: { ownerId: { in: ids }, stage: { in: OPEN_STAGES } }, orderBy: { openedAt: "asc" }, include: { participants: victimName } });
    const assessing = await tx.case.groupBy({ by: ["assessorId"], where: { assessorId: { in: ids }, stage: { in: ["ASSESSMENT", "REVIEW"] } }, _count: true });
    const overdue = await tx.task.groupBy({ by: ["ownerId"], where: { ownerId: { in: ids }, status: "OPEN", dueAt: { lt: new Date() } }, _count: true });
    const move = can(user, "referral.allocate");
    return (
      <>
        <PageHeader title="Team workload" intro="Who has space, and who needs help. Nobody can be given more cases than their limit." />
        {!team.length && <Card><Empty title="No caseworkers yet">Employees whose role can work on cases appear here.</Empty></Card>}
        <div className="space-y-4">
          {[...team].sort((a, b) => b.capacity - b.open - (a.capacity - a.open)).map((o) => {
            const own = cases.filter((c) => c.ownerId === o.id);
            const high = own.filter((c) => c.riskLevel === "HIGH").length;
            const late = overdue.find((x) => x.ownerId === o.id)?._count ?? 0;
            return (
              <details key={o.id} className="group overflow-hidden rounded-2xl border border-line bg-white shadow-card">
                <summary className="flex flex-wrap items-center gap-x-8 gap-y-3 px-5 py-4 hover:bg-slate-50">
                  <span className="flex min-w-60 flex-1 items-center gap-3"><Avatar name={o.name} /><span><span className="block font-bold">{o.name}</span><span className="block text-sm text-muted">{o.role?.name}</span></span></span>
                  <Meter value={o.open} max={o.capacity} label={`${o.open} of ${o.capacity} cases`} />
                  <span className="flex flex-wrap gap-2">{high > 0 && <Badge tone="red">{high} high risk</Badge>}{late > 0 && <Badge tone="amber">{late} overdue</Badge>}<Badge>{assessing.find((x) => x.assessorId === o.id)?._count ?? 0} assessments</Badge></span>
                  <span className="font-semibold text-teal"><span className="group-open:hidden">Show cases</span><span className="hidden group-open:inline">Hide cases</span></span>
                </summary>
                <div className="border-t border-line">
                  <Table caption={`Cases for ${o.name}`} columns={["Case", { label: "Concern", hide: "md" }, { label: "Open for", hide: "md" }, { label: "Move", hidden: true, end: true }]} empty={<p className="px-5 py-6 text-muted">No active cases.</p>}
                    rows={own.map((c) => ({ key: c.id, cells: [<TextLink key="r" href={`/cases/${c.id}`} sub={c.reference}>{c.participants[0] ? fullName(c.participants[0].person) : "Person not identified"}</TextLink>, c.concernType, `${daysSince(c.openedAt)} days`,
                      move ? <FormDialog key="m" small trigger="Move" title={`Move ${c.reference}`} intro="Open tasks move with the case." action={transferCase} submitLabel="Move case"><input type="hidden" name="caseId" value={c.id} /><Choose name="officerId" label="New caseworker" placeholder="Choose a caseworker" options={officerOptions(team.filter((x) => x.id !== o.id))} /><Area name="reason" label="Reason" maxLength={500} /></FormDialog> : ""] }))} />
                </div>
              </details>
            );
          })}
        </div>
      </>
    );
  });
}
