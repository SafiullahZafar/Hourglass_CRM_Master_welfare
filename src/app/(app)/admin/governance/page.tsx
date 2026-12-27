import { Check as Tick, Lock, Pencil, Plus } from "lucide-react";
import type { Metadata } from "next";
import { Check, Choose, Field, FormDialog, FormGrid } from "@/components/form";
import { Badge, Card, Empty, PageHeader, Table, Tabs, Two } from "@/components/ui";
import type { RetentionRule } from "@/generated/prisma/client";
import { formatDate } from "@/lib/dates";
import { labelOf, REQUEST_STEPS } from "@/lib/options";
import { addRequest, advanceRequest, saveRetention } from "@/server/app/actions/admin";
import type { Search } from "@/server/app/queries";
import { can, requirePermission } from "@/server/auth/session";
import { withBusiness } from "@/server/db";

export const metadata: Metadata = { title: "Data governance" };
const CHECKS: Record<string, string> = { IDENTITY: "I have checked who is asking", REVIEW: "I have removed other people's details" };

function RuleFields({ rule: r }: { rule?: RetentionRule }) {
  return <>{r && <input type="hidden" name="id" value={r.id} />}<FormGrid><Field name="category" label="Type of record" defaultValue={r?.category} maxLength={80} /><Field name="months" label="Keep for (months)" type="number" min={1} max={600} defaultValue={r?.months ?? 36} /><Check name="hold" label="On hold" hint="Records on hold must not be deleted" defaultChecked={r?.hold} wide /><Field name="holdReason" label="Reason for the hold" optional wide defaultValue={r?.holdReason ?? ""} /></FormGrid></>;
}

export default async function GovernancePage({ searchParams }: { searchParams: Search }) {
  const user = await requirePermission("governance.requests", "governance.settings");
  const requests = can(user, "governance.requests"), settings = can(user, "governance.settings");
  const tab = requests && ((await searchParams).tab !== "retention" || !settings) ? "requests" : "retention";
  return withBusiness(user.business.id, async (tx) => {
    const items = tab === "requests" ? await tx.governanceRequest.findMany({ orderBy: { dueAt: "asc" }, include: { owner: { select: { name: true } } } }) : [];
    const rules = tab === "retention" ? await tx.retentionRule.findMany({ orderBy: { category: "asc" } }) : [];
    return (
      <>
        <PageHeader title="Data governance" intro={tab === "requests" ? "Requests from people about their own information. The system never sends anything out." : "How long records are kept. Nothing is deleted automatically."}>
          {tab === "requests" ? <FormDialog triggerVariant="primary" trigger={<><Plus className="size-5" aria-hidden />Add request</>} title="Add an information request" intro="Do not write the person's name here." action={addRequest} submitLabel="Add request"><Choose name="type" label="Type" options={["Copy of personal data", "Correction of details", "Deletion of data", "Objection to use"].map((t) => [t, t] as const)} /></FormDialog>
            : <FormDialog triggerVariant="primary" trigger={<><Plus className="size-5" aria-hidden />Add rule</>} title="Add a retention rule" action={saveRetention} submitLabel="Save rule"><RuleFields /></FormDialog>}
        </PageHeader>
        {requests && settings && <Tabs label="Governance" items={[{ href: "/admin/governance", label: "Requests", active: tab === "requests" }, { href: "/admin/governance?tab=retention", label: "Retention", active: tab === "retention" }]} />}
        {tab === "requests" ? (
          <div className="space-y-4">
            {!items.length && <Card><Empty title="No requests" /></Card>}
            {items.map((r) => {
              const step = REQUEST_STEPS.findIndex(([v]) => v === r.status);
              const next = REQUEST_STEPS[step + 1];
              return (
                <Card key={r.id} title={r.reference} note={`${r.type}, due ${formatDate(r.dueAt)}, ${r.owner?.name ?? "nobody assigned yet"}`} action={next ? <FormDialog small trigger="Next step" title={`Move to: ${next[1].toLowerCase()}`} action={advanceRequest} submitLabel="Move to next step"><input type="hidden" name="id" value={r.id} />{CHECKS[r.status] ? <Check name="confirmed" label={CHECKS[r.status]} /> : <p>{r.reference} moves from {labelOf(REQUEST_STEPS, r.status).toLowerCase()} to {next[1].toLowerCase()}.</p>}</FormDialog> : <Badge tone="green" icon={Tick}>Complete</Badge>}>
                  <ol className="grid gap-3 sm:grid-cols-5">{REQUEST_STEPS.map(([v, label], i) => <li key={v} aria-current={i === step ? "step" : undefined} className={`flex items-center gap-2.5 sm:block ${i === step ? "font-bold" : i > step ? "text-muted" : ""}`}><span className={`flex size-8 items-center justify-center rounded-full text-sm font-bold sm:mb-2 ${i <= step ? "bg-brand text-ink" : "bg-zinc-200 text-muted"}`}>{i < step ? <Tick className="size-4" aria-label="Done" /> : i + 1}</span>{label}</li>)}</ol>
                </Card>
              );
            })}
          </div>
        ) : (
          <Card flush title="Retention rules" note="Sample periods. Agree the real ones with your data protection lead.">
            <Table caption="Retention rules" columns={["Type of record", "Keep for", { label: "Hold", hide: "md" }, { label: "Action", hidden: true, end: true }]} empty={<Empty title="No rules yet" />}
              rows={rules.map((r) => ({ key: r.id, cells: [<Two key="c" sub={r.holdReason}>{r.category}</Two>, `${r.months} months`, r.hold ? <Badge key="h" tone="amber" icon={Lock}>On hold</Badge> : "No", <FormDialog key="e" small trigger={<><Pencil className="size-4" aria-hidden />Edit</>} title={`Edit ${r.category.toLowerCase()}`} action={saveRetention} submitLabel="Save rule"><RuleFields rule={r} /></FormDialog>] }))} />
          </Card>
        )}
      </>
    );
  });
}
