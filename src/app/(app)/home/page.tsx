import { AlertTriangle, BarChart3, CalendarClock, CheckCircle2, ClipboardCheck, FileWarning, FolderOpen, GraduationCap, Inbox, PhoneIncoming, Plug, PoundSterling, ShieldAlert, UserCheck, Users } from "lucide-react";
import type { Metadata } from "next";
import { ColumnChart, Card, Empty, LinkButton, PageHeader, PriorityBadge, RiskBadge, RowLink, StageBadge, StatGrid, StatTile } from "@/components/ui";
import { ago, formatDate, formatDateTime, formatLongDate } from "@/lib/dates";
import { invoiceTotals, money } from "@/lib/options";
import { caseScope, OPEN_STAGES, taskScope } from "@/server/app/access";
import { fullName, victimName } from "@/server/app/queries";
import { buildReports } from "@/server/app/reports";
import { can, requireBusinessUser, type BusinessUser } from "@/server/auth/session";
import { withBusiness, type Tx } from "@/server/db";

export const metadata: Metadata = { title: "My day" };

const HEADINGS: Record<string, string> = {
  HELPLINE: "Handle incoming enquiries", FRONTLINE: "Work on your assigned cases", SPECIALIST: "Manage your specialist casework", LEAD: "Review risk and allocate work",
  REPORTING: "Review how the service is doing", TRAINING: "Manage training and invoices", ADMIN: "Keep the system running",
};

export default async function HomePage() {
  const user = await requireBusinessUser();
  return withBusiness(user.business.id, async (tx) => (
    <>
      <PageHeader title={`Hello, ${user.name.split(" ")[0]}`} intro={`${HEADINGS[user.roleCode ?? ""] ?? "Here is what needs attention"}. ${formatLongDate(new Date())}.`}>
        {can(user, "referral.allocate") && <LinkButton href="/referrals" variant="secondary">Review the queue</LinkButton>}
        {can(user, "inbox.view") && <LinkButton href="/inbox" variant="secondary">Open inbox</LinkButton>}
      </PageHeader>
      {can(user, "case.view") ? await casework(tx, user) : can(user, "training.manage") ? await training(tx) : can(user, "user.manage") ? await system(tx) : can(user, "report.casework") ? await totals(tx, user) : <Card><Empty title="Nothing to show yet">Your role has no daily work set up. Use the menu to open what you need.</Empty></Card>}
    </>
  ));
}

async function casework(tx: Tx, user: BusinessUser) {
  const now = new Date();
  const scope = caseScope(user);
  const lead = can(user, "assessment.review");
  const inbox = can(user, "inbox.view");
  const mine = !can(user, "case.view_all");
  const open = { AND: [scope, { stage: { not: "CLOSED" } }] };
  const newItems = inbox ? await tx.inboxItem.count({ where: { status: "NEW" } }) : 0;
  const claimed = inbox ? await tx.inboxItem.count({ where: { status: "CLAIMED", claimedById: user.id } }) : 0;
  const overdue = await tx.task.count({ where: { AND: [taskScope(user), { status: "OPEN", dueAt: { lt: now } }] } });
  const highRisk = await tx.case.count({ where: { AND: [open, { riskLevel: "HIGH" }] } });
  const toAssess = await tx.case.count({ where: { stage: "ASSESSMENT", ...(lead ? {} : { assessorId: user.id }) } });
  const toReview = lead ? await tx.assessment.count({ where: { status: "SUBMITTED" } }) : 0;
  const waiting = await tx.case.count({ where: { AND: [scope, { stage: { in: ["NEW", "WAITING", "READY"] } }] } });
  const closing = await tx.case.count({ where: { AND: [scope, { stage: "CLOSURE_REQUESTED" }] } });
  const active = await tx.case.count({ where: { AND: [scope, { stage: { in: OPEN_STAGES } }, mine ? { ownerId: user.id } : {}] } });
  const today = await tx.interaction.count({ where: { handlerId: user.id, createdAt: { gte: new Date(now.getTime() - 86_400_000) } } });
  const me = await tx.user.findUniqueOrThrow({ where: { id: user.id }, select: { capacity: true } });
  const tasks = await tx.task.findMany({ where: { AND: [taskScope(user), { status: "OPEN" }] }, orderBy: { dueAt: "asc" }, take: 6, include: { case: { select: { reference: true } }, owner: { select: { name: true } } } });
  const items = inbox ? await tx.inboxItem.findMany({ where: { status: "NEW" }, orderBy: { receivedAt: "asc" } }) : [];
  const order = ["RED", "AMBER", "GREEN"];
  items.sort((a, b) => order.indexOf(a.priority) - order.indexOf(b.priority));
  const cases = await tx.case.findMany({
    where: { AND: [scope, { stage: lead ? { in: ["REVIEW", "READY", "WAITING", "CLOSURE_REQUESTED"] } : mine ? { in: ["ASSESSMENT", "ACTIVE", "CLOSURE_REQUESTED"] } : { in: ["NEW", "WAITING"] } }] },
    orderBy: [{ riskLevel: { sort: "asc", nulls: "last" } }, { openedAt: "asc" }], take: 7, include: { participants: victimName },
  });

  return (
    <>
      <StatGrid>
        {lead ? (
          <>
            <StatTile icon={ClipboardCheck} label="Waiting for your review" value={toReview} href="/cases?stage=REVIEW" tone="blue" />
            <StatTile icon={Users} label="Waiting to be allocated" value={waiting} href="/referrals" tone="amber" />
            <StatTile icon={UserCheck} label="Closures to review" value={closing} href="/cases?stage=CLOSURE_REQUESTED" />
          </>
        ) : inbox ? (
          <>
            <StatTile icon={Inbox} label="New enquiries" value={newItems} href="/inbox" tone="blue" />
            <StatTile icon={PhoneIncoming} label="Claimed by you" value={claimed} href="/inbox?status=CLAIMED" />
            <StatTile icon={CheckCircle2} label="Logged by you today" value={today} href="/interactions" tone="green" />
          </>
        ) : (
          <>
            <StatTile icon={ClipboardCheck} label="Assessments to do" value={toAssess} href="/cases?stage=ASSESSMENT" tone="blue" />
            <StatTile icon={FolderOpen} label="Active cases" value={active} note={`of ${me.capacity} places`} href="/cases?stage=ACTIVE" />
            <StatTile icon={AlertTriangle} label="High risk" value={highRisk} href="/cases?risk=HIGH" tone="red" />
          </>
        )}
        <StatTile icon={CalendarClock} label="Overdue tasks" value={overdue} href="/tasks?view=overdue" tone={overdue ? "red" : "neutral"} />
      </StatGrid>
      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <Card flush title={lead ? "Needs a decision" : inbox ? "Priority enquiries" : "Your cases"} note={inbox && !lead ? "Urgent first, then oldest" : "Highest risk first"} action={<LinkButton href={inbox && !lead ? "/inbox" : "/cases"} variant="ghost" small>See all</LinkButton>}>
          {inbox && !lead
            ? items.length ? items.slice(0, 7).map((i) => <RowLink key={i.id} href={`/inbox?item=${i.id}`} title={i.subject} sub={`${i.channel}, ${ago(i.receivedAt)}`} end={<PriorityBadge value={i.priority} />} />) : <Empty title="The inbox is clear" icon={CheckCircle2} />
            : cases.length ? cases.map((c) => <RowLink key={c.id} href={`/cases/${c.id}`} title={c.participants[0] ? fullName(c.participants[0].person) : "Person not identified"} sub={`${c.reference}, ${c.concernType.toLowerCase()}`} end={<span className="flex flex-wrap justify-end gap-1.5"><RiskBadge value={c.riskLevel} /><span className="hidden sm:inline"><StageBadge value={c.stage} /></span></span>} />) : <Empty title="Nothing waiting" icon={CheckCircle2}>New work appears here when it is assigned.</Empty>}
        </Card>
        <Card flush title="Next tasks" action={<LinkButton href="/tasks" variant="ghost" small>See all</LinkButton>}>
          {tasks.length ? tasks.map((t) => (
            <RowLink key={t.id} href={t.caseId && can(user, "case.view") ? `/cases/${t.caseId}?tab=tasks` : "/tasks"} title={t.title}
              sub={<>{t.dueAt < now ? <strong className="text-red-800">Overdue, </strong> : null}{formatDateTime(t.dueAt)}{can(user, "task.team") && `, ${t.owner.name}`}</>} />
          )) : <Empty title="No open tasks" icon={CheckCircle2} />}
        </Card>
      </div>
    </>
  );
}

async function totals(tx: Tx, user: BusinessUser) {
  const { kpis, reports } = await buildReports(tx, user, "casework", 90);
  return (
    <>
      <StatGrid>{kpis.map((k) => <StatTile key={k.label} icon={BarChart3} label={k.label} value={k.value} href="/reports" note="Last 90 days" />)}</StatGrid>
      <Card title={reports[0].title} note={reports[0].note} action={<LinkButton href="/reports" variant="ghost" small>All reports</LinkButton>}><ColumnChart data={reports[0].data} unit="interactions" /></Card>
    </>
  );
}

async function training(tx: Tx) {
  const now = new Date();
  const sessions = await tx.trainingSession.findMany({ where: { startsAt: { gte: now } }, orderBy: { startsAt: "asc" }, take: 6, include: { bookings: { where: { status: "CONFIRMED" }, select: { seats: true } } } });
  const invoices = (await tx.invoice.findMany({ where: { status: "ISSUED" }, include: { payments: true }, orderBy: { dueAt: "asc" } })).map((i) => ({ ...i, ...invoiceTotals(i) })).filter((i) => i.balance > 0);
  const waitlist = await tx.booking.count({ where: { status: "WAITLIST" } });
  const owed = invoices.reduce((n, i) => n + i.balance, 0);
  return (
    <>
      <StatGrid>
        <StatTile icon={GraduationCap} label="Sessions coming up" value={sessions.length} href="/training" />
        <StatTile icon={Users} label="Seats booked" value={sessions.flatMap((s) => s.bookings).reduce((n, b) => n + b.seats, 0)} note="On upcoming sessions" href="/training" tone="blue" />
        <StatTile icon={CalendarClock} label="On the waiting list" value={waitlist} href="/training" tone="amber" />
        <StatTile icon={PoundSterling} label="Still owed" value={money(owed)} href="/invoices" tone={owed ? "red" : "neutral"} />
      </StatGrid>
      <div className="grid gap-6 xl:grid-cols-2">
        <Card flush title="Upcoming sessions">{sessions.length ? sessions.map((s) => <RowLink key={s.id} href="/training" title={s.title} sub={`${formatDateTime(s.startsAt)}, ${s.venue}`} end={<span className="text-sm">{s.bookings.reduce((n, b) => n + b.seats, 0)} of {s.capacity} seats</span>} />) : <Empty title="No sessions planned" />}</Card>
        <Card flush title="Unpaid invoices">{invoices.length ? invoices.map((i) => <RowLink key={i.id} href={`/invoices/${i.id}`} title={i.organisation} sub={<>{i.number}, {i.dueAt && i.dueAt < now ? <strong className="text-red-800">overdue since </strong> : "due "}{formatDate(i.dueAt)}</>} end={<strong>{money(i.balance)}</strong>} />) : <Empty title="Everything is paid" icon={CheckCircle2} />}</Card>
      </div>
    </>
  );
}

async function system(tx: Tx) {
  const since = new Date(new Date().getTime() - 7 * 86_400_000);
  const active = await tx.user.count({ where: { status: "ACTIVE" } });
  const blocked = await tx.user.count({ where: { status: "BLOCKED" } });
  const drafts = await tx.formField.count({ where: { status: "DRAFT" } });
  const failed = await tx.connectorRun.count({ where: { status: "FAILED", createdAt: { gte: since } } });
  const denied = await tx.auditLog.count({ where: { result: "DENIED", createdAt: { gte: since } } });
  const runs = await tx.connectorRun.findMany({ orderBy: { createdAt: "desc" }, take: 5 });
  return (
    <>
      <StatGrid>
        <StatTile icon={Users} label="Active accounts" value={active} note={`${blocked} blocked`} href="/admin/users" />
        <StatTile icon={FileWarning} label="Draft form fields" value={drafts} href="/admin/forms" tone="amber" />
        <StatTile icon={Plug} label="Connection errors" value={failed} note="Last 7 days" href="/admin/connections" tone={failed ? "red" : "neutral"} />
        <StatTile icon={ShieldAlert} label="Refused actions" value={denied} note="Last 7 days" href="/admin/audit?result=DENIED" tone="blue" />
      </StatGrid>
      <Card flush title="Latest connection runs">{runs.length ? runs.map((r) => <RowLink key={r.id} href="/admin/connections" title={r.connector} sub={`${r.detail} ${formatDateTime(r.createdAt)}`} />) : <Empty title="No runs yet" />}</Card>
    </>
  );
}
