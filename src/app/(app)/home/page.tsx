import { AlertTriangle, BarChart3, CalendarClock, CheckCircle2, ClipboardCheck, FileWarning, FolderCheck, FolderOpen, FolderPlus, GraduationCap, Inbox, PhoneIncoming, Plug, PoundSterling, Send, ShieldAlert, UserCheck, Users } from "lucide-react";
import type { Metadata } from "next";
import { Donut, SectionTitle, TrendChart } from "@/components/charts";
import { BarList, ColumnChart, Card, Empty, LinkButton, Meter, PageHeader, PriorityBadge, RiskBadge, RowLink, StageBadge, StatGrid, StatTile, Table, TextLink } from "@/components/ui";
import { ago, daysSince, formatDate, formatDateTime, formatLongDate } from "@/lib/dates";
import { invoiceTotals, money } from "@/lib/options";
import { caseScope, OPEN_STAGES, taskScope } from "@/server/app/access";
import { activityByDay, caseworkCharts, type Movement } from "@/server/app/dashboard";
import { fullName, officers, victimName } from "@/server/app/queries";
import { buildReports } from "@/server/app/reports";
import { can, requireBusinessUser, type BusinessUser } from "@/server/auth/session";
import { withBusiness, type Tx } from "@/server/db";

export const metadata: Metadata = { title: "My day" };

const HEADINGS: Record<string, string> = {
  HELPLINE: "Handle incoming enquiries",
  FRONTLINE: "Work on your assigned cases",
  SPECIALIST: "Manage your specialist casework",
  LEAD: "Review risk and allocate work",
  REPORTING: "Review how the service is doing",
  TRAINING: "Manage training and invoices",
  ADMIN: "Keep the system running",
};

export default async function HomePage() {
  const user = await requireBusinessUser();
  return withBusiness(user.business.id, async (tx) => (
    <>
      {/* ── Greeting header ───────────────────────── */}
      <div className="mb-8 flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-line bg-surface p-6 shadow-card">
        <div className="min-w-0">
          <p className="mb-1 text-xs font-bold uppercase tracking-widest text-muted">{formatLongDate(new Date())}</p>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Hello, {user.name.split(" ")[0]} 👋
          </h1>
          <p className="mt-1 text-muted">
            {HEADINGS[user.roleCode ?? ""] ?? "Here is what needs attention today."}
          </p>
        </div>
        <div className="no-print flex flex-wrap gap-2 pt-1">
          {can(user, "referral.allocate") && <LinkButton href="/referrals" variant="secondary">Review the queue</LinkButton>}
          {can(user, "inbox.view") && <LinkButton href="/inbox">Open inbox</LinkButton>}
        </div>
      </div>

      {can(user, "case.view")
        ? await casework(tx, user)
        : can(user, "training.manage")
        ? await training(tx, user)
        : can(user, "user.manage")
        ? await system(tx, user)
        : can(user, "report.casework")
        ? await totals(tx, user)
        : (
          <Card>
            <Empty title="Nothing to show yet">
              Your role has no daily work set up. Use the menu to open what you need.
            </Empty>
          </Card>
        )}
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

  const charts = await caseworkCharts(tx, user);
  const team = can(user, "workload.view") ? await officers(tx) : [];
  const recent = (m: Movement) => ({ value: m.now, trend: m.weekly, change: { now: m.now, before: m.before, period: "the 4 weeks before" } });

  return (
    <>
      {/* ── Priority KPIs ─────────────────────────── */}
      <SectionTitle note="Right now">Needs attention</SectionTitle>
      <StatGrid>
        {lead ? (
          <>
            <StatTile icon={ClipboardCheck} label="Waiting for your review"  value={toReview} href="/cases?stage=REVIEW" tone="teal" />
            <StatTile icon={Users}          label="Waiting to be allocated"   value={waiting}  href="/referrals"                 tone="amber" />
            <StatTile icon={UserCheck}      label="Closures to review"        value={closing}  href="/cases?stage=CLOSURE_REQUESTED" tone="blue" />
          </>
        ) : inbox ? (
          <>
            <StatTile icon={Inbox}         label="New enquiries"       value={newItems} href="/inbox"              tone="teal" />
            <StatTile icon={PhoneIncoming} label="Claimed by you"      value={claimed}  href="/inbox?status=CLAIMED" tone="blue" />
            <StatTile icon={CheckCircle2}  label="Logged by you today" value={today}    href="/interactions"       tone="green" />
          </>
        ) : (
          <>
            <StatTile icon={ClipboardCheck} label="Assessments to do" value={toAssess} href="/cases?stage=ASSESSMENT" tone="teal" />
            <StatTile icon={FolderOpen}     label="Active cases"       value={active}   note={`of ${me.capacity} places`} href="/cases?stage=ACTIVE" tone="blue" />
            <StatTile icon={AlertTriangle}  label="High risk"           value={highRisk} href="/cases?risk=HIGH"         tone="red" />
          </>
        )}
        <StatTile icon={CalendarClock} label="Overdue tasks" value={overdue} href="/tasks?view=overdue" tone={overdue ? "red" : "neutral"} />
      </StatGrid>

      {/* ── 4-week summary KPIs ───────────────────── */}
      <SectionTitle note={mine ? "Your own cases and contacts" : "The whole team"}>Last 4 weeks</SectionTitle>
      <StatGrid>
        <StatTile icon={PhoneIncoming} label="Interactions"   href="/interactions"       {...recent(charts.talked)}   />
        <StatTile icon={FolderPlus}    label="Cases opened"   href="/cases"              {...recent(charts.opened)}  tone="blue" />
        <StatTile icon={FolderCheck}   label="Cases closed"   href="/cases?view=closed"  {...recent(charts.closed)}  tone="green" />
        <StatTile icon={Send}          label="Referrals made" href="/referrals"           {...recent(charts.referred)} tone="amber" />
      </StatGrid>

      {/* ── Trend chart + donut ───────────────────── */}
      <SectionTitle>Activity trends</SectionTitle>
      <div className="mb-6 grid gap-5 xl:grid-cols-[2fr_1fr]">
        <Card title="Contacts and new cases" note="Each point is one week, named by its first day">
          <TrendChart heading="Week from" labels={charts.labels} series={charts.series} />
        </Card>
        <Card title="Open cases by risk" note="Risk level approved by a person">
          <Donut unit="open cases" data={charts.risk} />
        </Card>
      </div>

      {/* ── Live work ─────────────────────────────── */}
      <SectionTitle>Live work</SectionTitle>
      <div className="mb-6 grid gap-5 xl:grid-cols-[3fr_2fr]">
        <Card flush
          title={lead ? "Needs a decision" : inbox ? "Priority enquiries" : "Your cases"}
          note={inbox && !lead ? "Urgent first, then oldest" : "Highest risk first"}
          action={<LinkButton href={inbox && !lead ? "/inbox" : "/cases"} variant="ghost" small>See all</LinkButton>}
        >
          {inbox && !lead
            ? items.length
              ? items.slice(0, 7).map((i) => (
                  <RowLink key={i.id} href={`/inbox?item=${i.id}`} title={i.subject}
                    sub={`${i.channel}, ${ago(i.receivedAt)}`} end={<PriorityBadge value={i.priority} />} />
                ))
              : <Empty title="The inbox is clear" icon={CheckCircle2} />
            : <Table
                caption="Cases"
                columns={["Person", "Risk", { label: "Stage", hide: "md" }, { label: "Open", hide: "lg", end: true }]}
                empty={<Empty title="Nothing waiting" icon={CheckCircle2}>New work appears here when it is assigned.</Empty>}
                rows={cases.map((c) => ({ key: c.id, cells: [
                  <TextLink key="p" href={`/cases/${c.id}`} sub={`${c.reference}, ${c.concernType.toLowerCase()}`}>{c.participants[0] ? fullName(c.participants[0].person) : "Person not identified"}</TextLink>,
                  <RiskBadge key="r" value={c.riskLevel} />,
                  <StageBadge key="s" value={c.stage} />,
                  <span key="d" className="whitespace-nowrap">{daysSince(c.openedAt)} days</span>,
                ]}))}
              />
          }
        </Card>
        <Card flush title="Next tasks" action={<LinkButton href="/tasks" variant="ghost" small>See all</LinkButton>}>
          {tasks.length
            ? tasks.map((t) => (
                <RowLink key={t.id}
                  href={t.caseId && can(user, "case.view") ? `/cases/${t.caseId}?tab=tasks` : "/tasks"}
                  title={t.title}
                  sub={<>{t.dueAt < now ? <strong className="font-bold text-red-700">Overdue, </strong> : null}{formatDateTime(t.dueAt)}{can(user, "task.team") && `, ${t.owner.name}`}</>}
                />
              ))
            : <Empty title="No open tasks" icon={CheckCircle2} />}
        </Card>
      </div>

      {/* ── Breakdown charts ──────────────────────── */}
      <SectionTitle>Breakdown</SectionTitle>
      <div className="grid gap-5 lg:grid-cols-2 xl:grid-cols-3">
        <Card title="Open cases by stage"   note="Where the work is now"><BarList data={charts.stages} /></Card>
        <Card title="Open cases by concern" note="Each case is counted once"><BarList data={charts.concerns} /></Card>
        {team.length ? (
          <Card title="Team caseload" note="Active cases against each person's limit"
            action={<LinkButton href="/workload" variant="ghost" small>See all</LinkButton>}
          >
            <ul className="space-y-4">
              {[...team].sort((a, b) => b.open / b.capacity - a.open / a.capacity).slice(0, 7).map((o) => (
                <li key={o.id}>
                  <span className="mb-1.5 block text-sm font-semibold">{o.name}</span>
                  <Meter value={o.open} max={o.capacity} label={`${o.open} of ${o.capacity} cases`} />
                </li>
              ))}
            </ul>
          </Card>
        ) : (
          <Card title="Contacts by channel" note="Last 8 weeks"><BarList data={charts.channels} /></Card>
        )}
      </div>
    </>
  );
}

async function totals(tx: Tx, user: BusinessUser) {
  const { kpis, reports } = await buildReports(tx, user, "casework", 90);
  return (
    <>
      <SectionTitle note="Last 90 days">Summary</SectionTitle>
      <StatGrid>
        {kpis.map((k) => (
          <StatTile key={k.label} icon={BarChart3} label={k.label} value={k.value} href="/reports"
            note={k.label.endsWith("now") ? "Right now" : "Last 90 days"} />
        ))}
      </StatGrid>
      <div className="mb-6">
        <Card title={reports[0].title} note={reports[0].note}
          action={<LinkButton href="/reports" variant="ghost" small>All reports</LinkButton>}
        >
          <ColumnChart data={reports[0].data} unit="interactions" />
        </Card>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        {reports.filter((r) => ["channel", "concern", "stage", "nation"].includes(r.key)).map((r) => (
          <Card key={r.key} title={r.title} note={r.note}><BarList data={r.data} /></Card>
        ))}
      </div>
    </>
  );
}

async function training(tx: Tx, user: BusinessUser) {
  const now = new Date();
  const sessions = await tx.trainingSession.findMany({ where: { startsAt: { gte: now } }, orderBy: { startsAt: "asc" }, take: 6, include: { bookings: { where: { status: "CONFIRMED" }, select: { seats: true } } } });
  const invoices = (await tx.invoice.findMany({ where: { status: "ISSUED" }, include: { payments: true }, orderBy: { dueAt: "asc" } })).map((i) => ({ ...i, ...invoiceTotals(i) })).filter((i) => i.balance > 0);
  const waitlist = await tx.booking.count({ where: { status: "WAITLIST" } });
  const owed = invoices.reduce((n, i) => n + i.balance, 0);
  const late = invoices.filter((i) => i.dueAt && i.dueAt < now).reduce((n, i) => n + i.balance, 0);
  const paid = (await tx.payment.aggregate({ _sum: { amountPence: true }, where: { invoice: { status: "ISSUED" } } }))._sum.amountPence ?? 0;
  const { reports } = await buildReports(tx, user, "training", 365);
  return (
    <>
      <SectionTitle note="Right now">Overview</SectionTitle>
      <StatGrid>
        <StatTile icon={GraduationCap}  label="Sessions coming up"  value={sessions.length} href="/training" />
        <StatTile icon={Users}          label="Seats booked"         value={sessions.flatMap((s) => s.bookings).reduce((n, b) => n + b.seats, 0)} note="On upcoming sessions" href="/training" tone="blue" />
        <StatTile icon={CalendarClock}  label="On the waiting list"  value={waitlist} href="/training" tone="amber" />
        <StatTile icon={PoundSterling}  label="Still owed"           value={money(owed)} href="/invoices" tone={owed ? "red" : "neutral"} />
      </StatGrid>
      <div className="mb-6 grid gap-5 xl:grid-cols-3">
        <Card title="Invoice money" note="All issued invoices">
          <Donut unit="invoiced" show={money} data={[
            { label: "Paid",        value: paid,       tone: "one" },
            { label: "Not due yet", value: owed - late, tone: "three" },
            { label: "Overdue",     value: late,        tone: "two" },
          ]} />
        </Card>
        {reports.filter((r) => r.key !== "attendees").map((r) => (
          <Card key={r.key} title={r.title} note="Last 12 months"><BarList data={r.data} /></Card>
        ))}
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        <Card flush title="Upcoming sessions">
          {sessions.length
            ? sessions.map((s) => (
                <RowLink key={s.id} href="/training" title={s.title}
                  sub={`${formatDateTime(s.startsAt)}, ${s.venue}`}
                  end={<span className="text-sm font-medium">{s.bookings.reduce((n, b) => n + b.seats, 0)} of {s.capacity} seats</span>} />
              ))
            : <Empty title="No sessions planned" />}
        </Card>
        <Card flush title="Unpaid invoices">
          {invoices.length
            ? invoices.map((i) => (
                <RowLink key={i.id} href={`/invoices/${i.id}`} title={i.organisation}
                  sub={<>{i.number}, {i.dueAt && i.dueAt < now ? <strong className="text-red-700">overdue since </strong> : "due "}{formatDate(i.dueAt)}</>}
                  end={<strong>{money(i.balance)}</strong>} />
              ))
            : <Empty title="Everything is paid" icon={CheckCircle2} />}
        </Card>
      </div>
    </>
  );
}

async function system(tx: Tx, user: BusinessUser) {
  const since = new Date(new Date().getTime() - 7 * 86_400_000);
  const active = await tx.user.count({ where: { status: "ACTIVE" } });
  const blocked = await tx.user.count({ where: { status: "BLOCKED" } });
  const drafts = await tx.formField.count({ where: { status: "DRAFT" } });
  const failed = await tx.connectorRun.count({ where: { status: "FAILED", createdAt: { gte: since } } });
  const denied = await tx.auditLog.count({ where: { result: "DENIED", createdAt: { gte: since } } });
  const runs = await tx.connectorRun.findMany({ orderBy: { createdAt: "desc" }, take: 5 });
  const activity = can(user, "audit.view") ? await activityByDay(tx) : null;
  const { reports } = await buildReports(tx, user, "system", 90);
  return (
    <>
      <SectionTitle note="Right now">System health</SectionTitle>
      <StatGrid>
        <StatTile icon={Users}       label="Active accounts"   value={active}  note={`${blocked} blocked`} href="/admin/users" />
        <StatTile icon={FileWarning} label="Draft form fields" value={drafts}  href="/admin/forms"                              tone="amber" />
        <StatTile icon={Plug}        label="Connection errors" value={failed}  note="Last 7 days" href="/admin/connections"     tone={failed ? "red" : "neutral"} />
        <StatTile icon={ShieldAlert} label="Refused actions"   value={denied}  note="Last 7 days" href="/admin/audit?result=DENIED" tone="blue" />
      </StatGrid>
      <div className="mb-6 grid gap-5 xl:grid-cols-3">
        {activity && (
          <Card title="Activity, last 14 days" note="Everything written to the log" className="xl:col-span-2">
            <TrendChart heading="Day" {...activity} />
          </Card>
        )}
        <Card title={reports[0].title} note={reports[0].note}>
          <BarList data={reports[0].data} />
        </Card>
      </div>
      <Card flush title="Latest connection runs">
        {runs.length
          ? runs.map((r) => (
              <RowLink key={r.id} href="/admin/connections" title={r.connector}
                sub={`${r.detail} ${formatDateTime(r.createdAt)}`} />
            ))
          : <Empty title="No runs yet" />}
      </Card>
    </>
  );
}
