import { ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionForm, Area, Check, Choose, Field, FormGrid } from "@/components/form";
import { Badge, Card, Details, Empty, Notice, PageHeader, PriorityBadge, RiskBadge } from "@/components/ui";
import { addDays, formatDate, formatDateTime, toDateInput } from "@/lib/dates";
import { INDICATORS, PRIORITIES, RISKS } from "@/lib/options";
import { canManage, findCase } from "@/server/app/access";
import { reviewAssessment, submitAssessment } from "@/server/app/actions/cases";
import { isUuid } from "@/server/app/queries";
import { can, requirePermission } from "@/server/auth/session";
import { withBusiness } from "@/server/db";

export const metadata: Metadata = { title: "Risk review" };

export default async function RiskPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("case.view");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  return withBusiness(user.business.id, async (tx) => {
    const c = await findCase(tx, user, id);
    if (!c) notFound();
    const header = <PageHeader title="Risk review" back={[`/cases/${id}`, c.reference]} intro="People decide the risk level. A score never changes it." />;
    if (!can(user, "case.detail")) return <>{header}<Card title="First concern"><p className="mb-5 text-lg">{c.summary}</p><Details items={[["Concern", c.concernType], ["Priority", <PriorityBadge key="p" value={c.priority} />], ["Risk", <RiskBadge key="r" value={c.riskLevel} />]]} /></Card></>;

    const items = await tx.assessment.findMany({ where: { caseId: id }, orderBy: { version: "desc" }, include: { assessor: { select: { name: true } }, reviewer: { select: { name: true } } } });
    const latest = items[0];
    const pending = latest?.status === "SUBMITTED";
    const canAssess = can(user, "assessment.submit") && !pending && (c.assessorId === user.id || canManage(user, c)) && !["CLOSED", "CLOSURE_REQUESTED"].includes(c.stage);
    const mayReview = pending && can(user, "assessment.review");
    return (
      <>
        {header}
        <div className="grid items-start gap-6 xl:grid-cols-[1.4fr_1fr]">
          <div className="space-y-6">
            {mayReview && (latest.assessorId === user.id ? <Notice tone="amber" title="Someone else must review this">You wrote this assessment, so another lead has to approve it.</Notice> : (
              <Card title="Your decision" note={`Version ${latest.version} from ${latest.assessor.name}`}>
                <ActionForm action={reviewAssessment} submitLabel="Save decision">
                  <input type="hidden" name="id" value={latest.id} />
                  <Choose name="decision" label="Decision" placeholder="Choose a decision" options={[["APPROVED", "Approve this assessment"], ["RETURNED", "Return it for changes"]]} />
                  <Area name="reviewNote" label="Note" optional hint="Required when you return it" maxLength={1000} />
                </ActionForm>
              </Card>))}
            {latest?.status === "RETURNED" && <Notice tone="amber" title="Returned for changes">{latest.reviewNote}</Notice>}
            {canAssess && (
              <Card title={latest ? `Record version ${latest.version + 1}` : "Record an assessment"} note="Record only what is known">
                <ActionForm action={submitAssessment} submitLabel="Send for review">
                  <input type="hidden" name="caseId" value={id} />
                  <fieldset><legend className="mb-2 font-semibold">What has been seen or reported?</legend><div className="grid gap-2.5 sm:grid-cols-2">{INDICATORS.map(([v]) => <Check key={v} name="indicators[]" value={v} label={v} defaultChecked={latest?.indicators.includes(v)} />)}</div></fieldset>
                  <FormGrid>
                    <Choose name="riskLevel" label="Risk level" options={RISKS} placeholder="Choose the risk level" hint="Your professional judgement" /><Choose name="priority" label="Priority" options={PRIORITIES} placeholder="Choose the priority" />
                    <Field name="dashScore" label="DASH score" type="number" min={0} max={27} optional hint="Record it only if the form was completed" /><Field name="reviewDate" label="Review by" type="date" defaultValue={toDateInput(addDays(28))} />
                    <Area name="rationale" label="Why did you choose this level?" rows={4} /><Area name="safetyPlan" label="Safety plan" optional rows={4} defaultValue={latest?.safetyPlan ?? ""} />
                    <Field name="crimeReference" label="Crime reference" optional maxLength={60} />
                  </FormGrid>
                </ActionForm>
              </Card>
            )}
            {items.map((a) => (
              <Card key={a.id} title={`Version ${a.version}`} note={`${a.assessor.name}, ${formatDateTime(a.createdAt)}`} action={<Badge tone={a.status === "APPROVED" ? "green" : a.status === "RETURNED" ? "amber" : "blue"}>{a.status === "APPROVED" ? "Approved" : a.status === "RETURNED" ? "Returned" : "Waiting for review"}</Badge>}>
                <div className="mb-5 flex flex-wrap gap-2"><RiskBadge value={a.riskLevel} /><PriorityBadge value={a.priority} /></div>
                <p className="mb-5">{a.rationale}</p>
                <Details items={[["Seen or reported", a.indicators.join(", ")], ["DASH score", a.dashScore ?? "Not recorded"], ["Safety plan", a.safetyPlan], ["Crime reference", a.crimeReference], ["Review by", formatDate(a.reviewDate)], ["Reviewed by", a.reviewer ? `${a.reviewer.name}, ${formatDate(a.reviewedAt)}` : "Not reviewed yet"], ...(a.reviewNote ? [["Review note", a.reviewNote] as [string, string]] : [])]} />
              </Card>
            ))}
            {!items.length && !canAssess && <Card><Empty title="No assessment yet" icon={ShieldCheck}>The assigned assessor records it here.</Empty></Card>}
          </div>
          <Card title="Current position" className="xl:sticky xl:top-24">
            <div className="mb-5 flex flex-wrap gap-2"><RiskBadge value={c.riskLevel} /><PriorityBadge value={c.priority} /></div>
            <Details items={[["Concern", c.concernType], ["Versions", items.length], ["Next review", latest ? formatDate(latest.reviewDate) : "Not set"]]} />
            <p className="mt-5 border-t border-line pt-4 text-sm text-muted">The indicators here are samples. Hourglass must agree the official form before real use.</p>
          </Card>
        </div>
      </>
    );
  });
}
