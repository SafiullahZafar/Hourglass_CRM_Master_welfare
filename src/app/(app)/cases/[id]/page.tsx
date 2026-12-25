import { AlertTriangle, ArrowRightLeft, CalendarPlus, CheckCircle2, FileLock2, MessageSquare, NotebookPen, PhoneIncoming, Send, ShieldCheck, StickyNote, UserPlus } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Area, Check, Choose, Field, FormDialog, FormGrid } from "@/components/form";
import { PersonPicker } from "@/components/person-picker";
import { FinishTask, ReferralFields, UpdateReferral } from "@/components/work-dialogs";
import { Badge, BarList, Card, Details, Empty, LinkButton, Notice, PageHeader, PriorityBadge, RiskBadge, SafetyBadge, StageBadge, Table, Tabs, TextLink, Two } from "@/components/ui";
import { daysSince, formatDate, formatDateTime } from "@/lib/dates";
import { labelOf, PARTICIPANT_ROLES, PRIORITIES, REFERRAL_STATUSES, REFERRAL_TYPES, TASK_TYPES, YES_NO_UNKNOWN } from "@/lib/options";
import { canManage, caseScope, taskScope } from "@/server/app/access";
import { addNote, addParticipant, addReferral, allocateAssessor, assignOwner, requestCasework, requestClosure, reviewClosure, saveOutcome, transferCase } from "@/server/app/actions/cases";
import { addTask } from "@/server/app/actions/tasks";
import { fullName, isUuid, officerOptions, officers, type Search } from "@/server/app/queries";
import { writeAudit } from "@/server/audit";
import { can, requirePermission } from "@/server/auth/session";
import { withBusiness } from "@/server/db";
import { getRequestInfo } from "@/server/request";

export const metadata: Metadata = { title: "Case" };
const SCORES = [["1", "1, very low"], ["2", "2, low"], ["3", "3, mixed"], ["4", "4, good"], ["5", "5, very good"]] as const;

export default async function CasePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Search }) {
  const user = await requirePermission("case.view");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const wanted = (await searchParams).tab;
  const detail = can(user, "case.detail");
  const tabs: [string, string][] = [["overview", "Overview"], ["people", "People"], ...(detail ? [["timeline", "Timeline"], ["safeguarding", "Safeguarding"]] as [string, string][] : []), ["referrals", "Referrals"], ...(detail ? [["tasks", "Tasks"], ["outcomes", "Outcomes"]] as [string, string][] : [])];
  const tab = tabs.find(([t]) => t === wanted)?.[0] ?? "overview";
  const request = await getRequestInfo();
  return withBusiness(user.business.id, async (tx) => {
    const c = await tx.case.findFirst({
      where: { AND: [{ id }, caseScope(user)] },
      include: { owner: { select: { name: true } }, assessor: { select: { name: true } }, participants: { orderBy: { createdAt: "asc" }, include: { person: { select: { id: true, firstName: true, lastName: true, contactSafety: true, contactNote: true, safeWindow: true } } } } },
    });
    if (!c) notFound();
    await writeAudit(tx, request, { businessId: user.business.id, userId: user.actorId, action: "case.view", targetType: "Case", targetId: id, result: "SUCCESS" });
    const victim = c.participants.find((p) => p.role === "Victim-survivor")?.person;
    const closed = c.stage === "CLOSED";
    const manage = canManage(user, c) && !closed;
    const allocate = can(user, "referral.allocate");
    const previous = c.previousId ? await tx.case.findFirst({ where: { AND: [{ id: c.previousId }, caseScope(user)] }, select: { id: true, reference: true } }) : null;
    const team = allocate && !closed ? await officers(tx) : [];
    const agencies = can(user, "referral.create") && !closed ? await tx.agency.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true, service: true } }) : [];
    const hidden = <input type="hidden" name="caseId" value={id} />;
    const canCall = victim && ["SAFE", "RESTRICTED"].includes(victim.contactSafety);

    const next: ReactNode[] = [];
    if (c.stage === "NEW" && can(user, "referral.create")) next.push(<FormDialog key="rq" triggerVariant="primary" trigger="Ask for casework" title="Ask for casework" intro="Adds this case to the lead's waiting list." action={requestCasework} submitLabel="Send to the lead">{hidden}<Area name="reason" label="Why is casework needed?" maxLength={1000} /></FormDialog>);
    if (allocate && ["NEW", "WAITING", "ASSESSMENT"].includes(c.stage)) next.push(<FormDialog key="al" triggerVariant="primary" trigger={c.assessorId ? "Change assessor" : "Choose an assessor"} title="Choose an assessor" intro="They can open this case until the assessment is approved." action={allocateAssessor} submitLabel="Give assessment">{hidden}<Choose name="officerId" label="Assessor" placeholder="Choose a caseworker" options={officerOptions(team)} /></FormDialog>);
    if (can(user, "assessment.submit") && (c.assessorId === user.id || manage) && ["NEW", "WAITING", "ASSESSMENT", "ACTIVE"].includes(c.stage)) next.push(<LinkButton key="as" href={`/cases/${id}/risk`} variant={c.stage === "ACTIVE" ? "secondary" : "primary"}><ShieldCheck className="size-4" aria-hidden />{c.stage === "ACTIVE" ? "Reassess risk" : "Record assessment"}</LinkButton>);
    if (c.stage === "REVIEW" && can(user, "assessment.review")) next.push(<LinkButton key="rv" href={`/cases/${id}/risk`}><ShieldCheck className="size-4" aria-hidden />Review assessment</LinkButton>);
    if (c.stage === "READY" && allocate) next.push(<FormDialog key="ow" triggerVariant="primary" trigger="Assign to a caseworker" title="Assign this case" action={assignOwner} submitLabel="Assign case">{hidden}<Choose name="officerId" label="Caseworker" placeholder="Choose a caseworker" options={officerOptions(team)} hint="Someone who is full cannot take another case." /></FormDialog>);
    if (c.stage === "CLOSURE_REQUESTED" && can(user, "case.close")) next.push(<FormDialog key="cl" triggerVariant="primary" trigger="Review closure" title="Review closure" intro={c.closureNote} action={reviewClosure} submitLabel="Save decision">{hidden}<Choose name="decision" label="Decision" placeholder="Choose a decision" options={[["APPROVE", "Approve and close the case"], ["RETURN", "Return to the case owner"]]} /><Area name="note" label="Note" optional hint="Required when you return it" maxLength={1000} /></FormDialog>);
    if (manage) {
      next.push(<FormDialog key="nt" trigger={<><NotebookPen className="size-4" aria-hidden />Add note</>} title="Add a note" action={addNote} submitLabel="Add note">{hidden}<Area name="body" label="Note" rows={6} maxLength={5000} />{can(user, "note.restricted") && <Check name="restricted" label="Restricted note" hint="Only specialists on this case and leads can read it" defaultChecked={user.roleCode === "SPECIALIST"} />}</FormDialog>);
      next.push(<LinkButton key="in" href={`/interactions/new?case=${id}`} variant="secondary"><PhoneIncoming className="size-4" aria-hidden />Log contact</LinkButton>);
    }
    if (manage && c.stage === "ACTIVE") next.push(<FormDialog key="rc" trigger="Ask to close" title="Ask to close this case" intro="A lead checks and approves it." action={requestClosure} submitLabel="Send for review">{hidden}<Area name="closureNote" label="What was achieved, and why is it ready to close?" maxLength={1000} /></FormDialog>);
    if (allocate && ["ACTIVE", "CLOSURE_REQUESTED"].includes(c.stage)) next.push(<FormDialog key="tr" trigger={<><ArrowRightLeft className="size-4" aria-hidden />Move case</>} title="Move to another caseworker" intro="Open tasks move with the case." action={transferCase} submitLabel="Move case">{hidden}<Choose name="officerId" label="New caseworker" placeholder="Choose a caseworker" options={officerOptions(team.filter((o) => o.id !== c.ownerId))} /><Area name="reason" label="Reason" maxLength={500} /></FormDialog>);

    return (
      <>
        <PageHeader title={victim ? fullName(victim) : "Person not identified"} back={["/cases", "Cases"]} intro={<><strong className="text-navy">{c.reference}</strong>, {c.concernType.toLowerCase()}, open {daysSince(c.openedAt)} days</>}>
          <span className="flex flex-wrap items-center gap-2"><StageBadge value={c.stage} /><RiskBadge value={c.riskLevel} /><PriorityBadge value={c.priority} /></span>
        </PageHeader>
        {victim && <Notice tone={canCall ? (victim.contactSafety === "SAFE" ? "green" : "amber") : "red"} icon={canCall && victim.contactSafety === "SAFE" ? CheckCircle2 : AlertTriangle} title={victim.contactSafety === "SAFE" ? "Safe to contact" : victim.contactSafety === "RESTRICTED" ? "Safe to contact, with limits" : victim.contactSafety === "PROHIBITED" ? "Do not contact this person" : "Not known if contact is safe"}>{[victim.contactNote, victim.safeWindow && `Safe times: ${victim.safeWindow}.`].filter(Boolean).join(" ") || null}</Notice>}
        {next.length > 0 && <div className="no-print mb-6 flex flex-wrap gap-2">{next}</div>}
        <Tabs label="Case" items={tabs.map(([t, label]) => ({ href: `/cases/${id}?tab=${t}`, label, active: tab === t }))} />

        {tab === "overview" && (
          <div className="grid items-start gap-6 xl:grid-cols-[1.4fr_1fr]">
            <Card title="Summary"><p className="mb-6 text-lg leading-relaxed">{c.summary}</p>
              <Details items={[["Concern", c.concernType], ["Domestic abuse", labelOf(YES_NO_UNKNOWN, c.domesticAbuse)], ["Nation", c.nation], ["Earlier case", previous && <TextLink href={`/cases/${previous.id}`}>{previous.reference}</TextLink>], ...(c.closedAt ? [["Closed", formatDate(c.closedAt)], ["Reason for closing", c.closureNote]] as [string, ReactNode][] : [])]} />
            </Card>
            <Card title="Who and when"><Details items={[["Case owner", c.owner?.name ?? "Nobody yet"], ...(detail ? [["Assessor", c.assessor?.name ?? "None now"] as [string, ReactNode]] : []), ["Opened", formatDate(c.openedAt)], ["Last contact", formatDate(c.lastContactAt)]]} /></Card>
          </div>
        )}
        {tab === "people" && (
          <Card flush title="People on this case" action={manage && <FormDialog small trigger={<><UserPlus className="size-4" aria-hidden />Add person</>} title="Add a person to this case" action={addParticipant} submitLabel="Add person">{hidden}<PersonPicker name="personId" label="Find the person" /><Choose name="role" label="Part in this case" options={PARTICIPANT_ROLES} placeholder="Choose their part" /></FormDialog>}>
            <Table caption="People on this case" columns={["Name", "Part in this case", { label: "Contact", hide: "md" }]} empty={<Empty title="Nobody has been identified yet" />}
              rows={c.participants.map((p) => ({ key: p.id, cells: [<TextLink key="n" href={`/people/${p.person.id}`}>{fullName(p.person)}</TextLink>, p.role, <SafetyBadge key="s" value={p.person.contactSafety} />] }))} />
          </Card>
        )}
        {tab === "timeline" && await timeline()}
        {tab === "safeguarding" && await safeguarding()}
        {tab === "referrals" && await referrals()}
        {tab === "tasks" && await tasks()}
        {tab === "outcomes" && await outcomes()}
      </>
    );

    async function timeline() {
      const restricted = can(user, "note.restricted");
      const notes = await tx.note.findMany({ where: { caseId: id, ...(restricted ? {} : { restricted: false }) }, include: { author: { select: { name: true } } } });
      const talks = await tx.interaction.findMany({ where: { caseId: id }, include: { handler: { select: { name: true } } } });
      const entries = [
        ...notes.map((n) => ({ id: n.id, at: n.createdAt, by: n.author.name, title: n.restricted ? "Restricted note" : "Note", body: n.body, extra: null as string | null, custom: [] as { label: string; value: string }[], restricted: n.restricted, Icon: n.restricted ? FileLock2 : StickyNote })),
        ...talks.map((i) => ({ id: i.id, at: i.receivedAt, by: i.handler.name, title: `${i.direction === "INBOUND" ? "Inbound" : "Outbound"} ${i.channel.toLowerCase()}`, body: i.summary, extra: i.advice, custom: Object.values(i.custom as Record<string, { label: string; value: string }>), restricted: false, Icon: MessageSquare })),
      ].sort((a, b) => b.at.getTime() - a.at.getTime());
      return (
        <Card title="Timeline" note="Newest first">
          {entries.length ? (
            <ol className="relative space-y-6 before:absolute before:bottom-2 before:left-5 before:top-2 before:w-px before:bg-line">
              {entries.map((e) => (
                <li key={e.id} className="relative flex gap-4">
                  <span className={`z-10 flex size-10 shrink-0 items-center justify-center rounded-full ring-4 ring-white ${e.restricted ? "bg-amber-100 text-amber-900" : "bg-teal-soft text-teal"}`}><e.Icon className="size-5" aria-hidden /></span>
                  <div className={`min-w-0 flex-1 ${e.restricted ? "rounded-xl bg-amber-50 p-4" : "pt-1.5"}`}>
                    <p className="font-semibold">{e.title}</p><p className="mb-1.5 text-sm text-muted">{formatDateTime(e.at)}, {e.by}</p>
                    <p className="whitespace-pre-line">{e.body}</p>
                    {e.extra && <p className="mt-1.5 text-muted"><strong>Advice:</strong> {e.extra}</p>}
                    {e.custom.map((x) => <p key={x.label} className="mt-1 text-muted"><strong>{x.label}</strong> {x.value}</p>)}
                  </div>
                </li>
              ))}
            </ol>
          ) : <Empty title="Nothing recorded yet" />}
        </Card>
      );
    }
    async function safeguarding() {
      const items = await tx.assessment.findMany({ where: { caseId: id }, orderBy: { version: "desc" }, include: { assessor: { select: { name: true } }, reviewer: { select: { name: true } } } });
      return (
        <Card flush title="Risk assessments" action={<LinkButton href={`/cases/${id}/risk`} variant="ghost" small>Open risk page</LinkButton>}>
          <Table caption="Risk assessments" columns={["Version", "Risk", "Status", { label: "Assessor", hide: "md" }, { label: "Review by", hide: "lg" }]} empty={<Empty title="No assessment yet" />}
            rows={items.map((a) => ({ key: a.id, cells: [<Two key="v" sub={formatDate(a.createdAt)}>Version {a.version}</Two>, <RiskBadge key="r" value={a.riskLevel} />, <Badge key="s" tone={a.status === "APPROVED" ? "green" : a.status === "RETURNED" ? "amber" : "blue"}>{a.status === "APPROVED" ? "Approved" : a.status === "RETURNED" ? "Returned" : "Waiting for review"}</Badge>, a.assessor.name, formatDate(a.reviewDate)] }))} />
        </Card>
      );
    }
    async function referrals() {
      const items = await tx.referral.findMany({ where: { caseId: id }, orderBy: { createdAt: "desc" }, include: { agency: { select: { name: true } } } });
      return (
        <Card flush title="Referrals" note="Kept as a record. The system does not send anything." action={can(user, "referral.create") && !closed && <FormDialog small trigger={<><Send className="size-4" aria-hidden />Record referral</>} title="Record a referral" intro="Nothing is sent to the other organisation." action={addReferral} submitLabel="Save referral">{hidden}<ReferralFields agencies={agencies.map((a) => [a.id, `${a.name}, ${a.service.toLowerCase()}`])} /></FormDialog>}>
          <Table caption="Referrals" columns={["Type", "Status", { label: "Due", hide: "md" }, { label: "Change", hidden: true, end: true }]} empty={<Empty title="No referrals yet" />}
            rows={items.map((r) => ({ key: r.id, cells: [<Two key="t" sub={r.agency?.name ?? r.reason}>{r.type === "INTERNAL" ? "Internal casework" : labelOf(REFERRAL_TYPES, r.type)}</Two>, r.type === "INTERNAL" ? <Badge key="s" tone="teal">{r.status === "DONE" ? "Assigned" : r.status[0] + r.status.slice(1).toLowerCase()}</Badge> : <Two key="s" sub={r.outcome}>{labelOf(REFERRAL_STATUSES, r.status)}</Two>, r.type === "INTERNAL" ? "" : formatDate(r.dueAt), r.type !== "INTERNAL" && can(user, "referral.create") ? <UpdateReferral key="u" id={r.id} status={r.status} outcome={r.outcome} /> : ""] }))} />
        </Card>
      );
    }
    async function tasks() {
      const items = await tx.task.findMany({ where: { AND: [{ caseId: id }, taskScope(user)] }, orderBy: [{ status: "desc" }, { dueAt: "asc" }], include: { owner: { select: { name: true } } } });
      return (
        <Card flush title="Tasks" action={!closed && can(user, "task.view") && <FormDialog small trigger={<><CalendarPlus className="size-4" aria-hidden />Add task</>} title="Add a task" action={addTask} submitLabel="Add task">{hidden}<FormGrid><Field name="title" label="What needs doing" wide maxLength={120} /><Choose name="type" label="Type" options={canCall ? TASK_TYPES : TASK_TYPES.filter(([t]) => t !== "Callback")} placeholder="Choose a type" hint={canCall ? undefined : "Callbacks are off until contact is recorded as safe."} /><Field name="dueAt" label="Due" type="datetime-local" /><Choose name="priority" label="Priority" options={PRIORITIES} defaultValue="AMBER" /></FormGrid></FormDialog>}>
          <Table caption="Tasks" columns={["Task", "Due", { label: "Owner", hide: "md" }, { label: "Action", hidden: true, end: true }]} empty={<Empty title="No tasks for you on this case" />}
            rows={items.map((t) => ({ key: t.id, cells: [<Two key="t" sub={t.resolution ?? t.type}>{t.title}</Two>, formatDateTime(t.dueAt), t.owner.name, t.status === "OPEN" ? <FinishTask key="f" id={t.id} title={t.title} /> : <Badge key="d" tone={t.status === "DONE" ? "green" : "neutral"}>{t.status === "DONE" ? "Done" : "Cancelled"}</Badge>] }))} />
        </Card>
      );
    }
    async function outcomes() {
      const items = await tx.outcome.findMany({ where: { caseId: id } });
      const found = (phase: string) => items.find((o) => o.phase === phase);
      return (
        <div className="grid gap-6 lg:grid-cols-2">
          {([["INITIAL", "At the start"], ["FINAL", "At the end"]] as const).map(([phase, title]) => {
            const o = found(phase);
            return (
              <Card key={phase} title={title} note="The person's own answers, from 1 to 5" action={manage && (phase === "INITIAL" || found("INITIAL")) && (
                <FormDialog small trigger={o ? "Change answers" : "Add answers"} title={`Answers ${title.toLowerCase()}`} intro="Sample questions, to be agreed with Hourglass." action={saveOutcome} submitLabel="Save answers">{hidden}<input type="hidden" name="phase" value={phase} />
                  <Choose name="safety" label="How safe do you feel?" options={SCORES} placeholder="Choose" defaultValue={String(o?.safety ?? "")} /><Choose name="confidence" label="How confident do you feel about your choices?" options={SCORES} placeholder="Choose" defaultValue={String(o?.confidence ?? "")} /><Choose name="support" label="How well supported do you feel?" options={SCORES} placeholder="Choose" defaultValue={String(o?.support ?? "")} /></FormDialog>)}>
                {o ? <BarList data={[{ label: "Safety", value: o.safety }, { label: "Confidence", value: o.confidence }, { label: "Support", value: o.support }]} max={5} /> : <Empty title="No answers yet" />}
              </Card>
            );
          })}
        </div>
      );
    }
  });
}
