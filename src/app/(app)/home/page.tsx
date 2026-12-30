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
  HELPLINE:  "Handle incoming enquiries",
  FRONTLINE: "Work on your assigned cases",
  SPECIALIST:"Manage your specialist casework",
  LEAD:      "Review risk and allocate work",
  REPORTING: "Review how the service is doing",
  TRAINING:  "Manage training and invoices",
  ADMIN:     "Keep the system running",
};

export default async function HomePage() {
  const user = await requireBusinessUser();
  return withBusiness(user.business.id, async (tx) => (
    <>
      {/* ── Hero greeting ───────────────────────────────────────── */}
      <div className="relative mb-8 overflow-hidden rounded-2xl bg-ink px-7 py-8 shadow-tile">
        {/* glow blobs */}
        <span aria-hidden className="pointer-events-none absolute -right-20 -top-20 size-64 rounded-full bg-brand opacity-10 blur-3xl" />
        <span aria-hidden className="pointer-events-none absolute -bottom-16 left-1/3 size-48 rounded-full bg-brand opacity-5 blur-2xl" />

        <div className="relative flex flex-wrap items-center justify-between gap-5">
          <div>
            <p className="mb-1 text-xs font-bold uppercase tracking-widest text-zinc-500">{formatLongDate(new Date())}</p>
            <h1 className="text-3xl font-black tracking-tight text-white sm:text-4xl">
              Hello, {user.name.split(" ")[0]} <span className="text-brand">👋</span>
            </h1>
            <p className="mt-1.5 text-zinc-400">
              {HEADINGS[user.roleCode ?? ""] ?? "Here is what needs attention today."}
            </p>
          </div>
          <div className="no-print flex flex-wrap gap-2">
            {can(user, "referral.allocate") && (
              <LinkButton href="/referrals" variant="secondary">Review the queue</LinkButton>
            )}
            {can(user, "inbox.view") && (
              <LinkButton href="/inbox">Open inbox</LinkButton>
            )}
          </div>
        </div>
      </div>

      {can(user, "case.view")       ? await casework(tx, user)
      : can(user, "training.manage") ? await training(tx, user)
      : can(user, "user.manage")     ? await system(tx, user)
      : can(user, "report.casework") ? await totals(tx, user)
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

/* ══════════════════════════════════════════════════════════════
   CASEWORK VIEW
══════════════════════════════════════════════════════════════ */

async function casework(tx: Tx, user: BusinessUser) {
  const now  = new Date();
  const scope = caseScope(user);
  const lead  = can(user, "assessment.review");
  const inbox = can(user, "inbox.view");
  const mine  = !can(user, "case.view_all");
  const open  = { AND: [scope, { stage: { not: "CLOSED" } }] };

  const [newItems, claimed, overdue, highRisk, toAssess, toReview, waiting, closing, active, today, me] = await Promise.all([
    inbox ? tx.inboxItem.count({ where: { status: "NEW" } }) : Promise.resolve(0),
    inbox ? tx.inboxItem.count({ where: { status: "CLAIMED", claimedById: user.id } }) : Promise.resolve(0),
    tx.task.count({ where: { AND: [taskScope(user), { status: "OPEN", dueAt: { lt: now } }] } }),
    tx.case.count({ where: { AND: [open, { riskLevel: "HIGH" }] } }),
    tx.case.count({ where: { stage: "ASSESSMENT", ...(lead ? {} : { assessorId: user.id }) } }),
    lead ? tx.assessment.count({ where: { status: "SUBMITTED" } }) : Promise.resolve(0),
    tx.case.count({ where: { AND: [scope, { stage: { in: ["NEW", "WAITING", "READY"] } }] } }),
    tx.case.count({ where: { AND: [scope, { stage: "CLOSURE_REQUESTED" }] } }),
    tx.case.count({ where: { AND: [scope, { stage: { in: OPEN_STAGES } }, mine ? { ownerId: user.id } : {}] } }),
    tx.interaction.count({ where: { handlerId: user.id, createdAt: { gte: new Date(now.getTime() - 86_400_000) } } }),
    tx.user.findUniqueOrThrow({ where: { id: user.id }, select: { capacity: true } }),
  ]);

  const tasks = await tx.task.findMany({
    where: { AND: [taskScope(user), { status: "OPEN" }] },
    orderBy: { dueAt: "asc" }, take: 6,
    include: { case: { select: { reference: true } }, owner: { select: { name: true } } },
  });
  const items = inbox ? await tx.inboxItem.findMany({ where: { status: "NEW" }, orderBy: { receivedAt: "asc" } }) : [];
  items.sort((a, b) => ["RED","AMBER","GREEN"].indexOf(a.priority) - ["RED","AMBER","GREEN"].indexOf(b.priority));

  const cases = await tx.case.findMany({
    where: { AND: [scope, { stage: lead
      ? { in: ["REVIEW","READY","WAITING","CLOSURE_REQUESTED"] }
      : mine
      ? { in: ["ASSESSMENT","ACTIVE","CLOSURE_REQUESTED"] }
      : { in: ["NEW","WAITING"] } }] },
    orderBy: [{ riskLevel: { sort: "asc", nulls: "last" } }, { openedAt: "asc" }],
    take: 7, include: { participants: victimName },
  });

  const charts = await caseworkCharts(tx, user);
  const team   = can(user, "workload.view") ? await officers(tx) : [];
  const recent = (m: Movement) => ({
    value: m.now, trend: m.weekly,
    change: { now: m.now, before: m.before, period: "the 4 weeks before" },
  });

  return (
    <>
      {/* ── Attention KPIs ──────────────────────────────────────── */}
      <SectionTitle note="right now">Needs attention</SectionTitle>
      <StatGrid>
        {lead ? (<>
          <StatTile icon={ClipboardCheck} label="Waiting for review"    value={toReview} href="/cases?stage=REVIEW"              tone="teal"  />
          <StatTile icon={Users}          label="Waiting to be allocated" value={waiting}  href="/referrals"                       tone="amber" />
          <StatTile icon={UserCheck}      label="Closures to review"     value={closing}  href="/cases?stage=CLOSURE_REQUESTED"   tone="blue"  />
        </>) : inbox ? (<>
          <StatTile icon={Inbox}         label="New enquiries"       value={newItems} href="/inbox"               tone="teal"  />
          <StatTile icon={PhoneIncoming} label="Claimed by you"      value={claimed}  href="/inbox?status=CLAIMED" tone="blue"  />
          <StatTile icon={CheckCircle2}  label="Logged today"        value={today}    href="/interactions"        tone="green" />
        </>) : (<>
          <StatTile icon={ClipboardCheck} label="Assessments to do" value={toAssess} href="/cases?stage=ASSESSMENT" tone="teal"  />
          <StatTile icon={FolderOpen}     label="Active cases"       value={active}   note={`of ${me.capacity} places`} href="/cases?stage=ACTIVE" tone="blue" />
          <StatTile icon={AlertTriangle}  label="High risk"           value={highRisk} href="/cases?risk=HIGH"         tone="red"  />
        </>)}
        <StatTile icon={CalendarClock} label="Overdue tasks" value={overdue} href="/tasks?view=overdue" tone={overdue ? "red" : "neutral"} />
      </StatGrid>

      {/* ── 4-week KPIs ─────────────────────────────────────────── */}
      <SectionTitle note={mine ? "your cases and contacts" : "the whole team"}>Last 4 weeks</SectionTitle>
      <StatGrid>
        <StatTile icon={PhoneIncoming} label="Interactions"   href="/interactions"      {...recent(charts.talked)}            />
        <StatTile icon={FolderPlus}    label="Cases opened"   href="/cases"             {...recent(charts.opened)}  tone="blue"  />
        <StatTile icon={FolderCheck}   label="Cases closed"   href="/cases?view=closed" {...recent(charts.closed)}  tone="green" />
        <StatTile icon={Send}          label="Referrals made" href="/referrals"          {...recent(charts.referred)} tone="amber" />
      </StatGrid>

      {/* ── Trend charts ────────────────────────────────────────── */}
      <SectionTitle note="week by week">Activity</SectionTitle>
      <div className="mb-6 grid gap-5 xl:grid-cols-[2fr_1fr]">
        <Card title="Contacts and new cases" note="each point is one week">
          <TrendChart heading="Week from" labels={charts.labels} series={charts.series} />
        </Card>
        <Card title="Open cases by risk" note="last approved risk level">
          <Donut unit="open cases" data={charts.risk} />
        </Card>
      </div>

      {/* ── Live work ───────────────────────────────────────────── */}
      <SectionTitle note="highest priority first">Live work</SectionTitle>
      <div className="mb-6 grid gap-5 xl:grid-cols-[3fr_2fr]">
        <Card flush
          title={lead ? "Needs a decision" : inbox ? "Priority enquiries" : "Your cases"}
          note={inbox && !lead ? "urgent first, then oldest" : "highest risk first"}
          action={<LinkButton href={inbox && !lead ? "/inbox" : "/cases"} variant="ghost" small>See all</LinkButton>}
        >
          {inbox && !lead
            ? items.length
              ? items.slice(0,7).map((i) => (
                  <RowLink key={i.id} href={`/inbox?item=${i.id}`} title={i.subject}
                    sub={`${i.channel}, ${ago(i.receivedAt)}`} end={<PriorityBadge value={i.priority} />} />
                ))
              : <Empty title="Inbox is clear" icon={CheckCircle2} />
            : <Table caption="Cases"
                columns={["Person","Risk",{label:"Stage",hide:"md"},{label:"Open",hide:"lg",end:true}]}
                empty={<Empty title="Nothing waiting" icon={CheckCircle2}>New work appears here when assigned.</Empty>}
                rows={cases.map((c) => ({ key: c.id, cells: [
                  <TextLink key="p" href={`/cases/${c.id}`} sub={`${c.reference}, ${c.concernType.toLowerCase()}`}>{c.participants[0] ? fullName(c.participants[0].person) : "Person not identified"}</TextLink>,
                  <RiskBadge key="r" value={c.riskLevel} />,
                  <StageBadge key="s" value={c.stage} />,
                  <span key="d" className="whitespace-nowrap">{daysSince(c.openedAt)}d</span>,
                ]}))}
              />
          }
        </Card>
        <Card flush title="Next tasks" action={<LinkButton href="/tasks" variant="ghost" small>See all</LinkButton>}>
          {tasks.length
            ? tasks.map((t) => (
                <RowLink key={t.id}
                  href={t.caseId && can(user,"case.view") ? `/cases/${t.caseId}?tab=tasks` : "/tasks"}
                  title={t.title}
                  sub={<>{t.dueAt < now && <strong className="text-red-600">Overdue · </strong>}{formatDateTime(t.dueAt)}{can(user,"task.team") && `, ${t.owner.name}`}</>}
                />
              ))
            : <Empty title="No open tasks" icon={CheckCircle2} />}
        </Card>
      </div>

      {/* ── Breakdown ───────────────────────────────────────────── */}
      <SectionTitle note="open cases">Breakdown</SectionTitle>
      <div className="grid gap-5 lg:grid-cols-2 xl:grid-cols-3">
        <Card title="By stage"   note="where the work is now"><BarList data={charts.stages} /></Card>
        <Card title="By concern" note="each case counted once"><BarList data={charts.concerns} /></Card>
        {team.length ? (
          <Card title="Team caseload" note="active against limit"
            action={<LinkButton href="/workload" variant="ghost" small>See all</LinkButton>}
          >
            <ul className="space-y-4">
              {[...team].sort((a,b) => b.open/b.capacity - a.open/a.capacity).slice(0,7).map((o) => (
                <li key={o.id}>
                  <span className="mb-1.5 block text-sm font-semibold">{o.name}</span>
                  <Meter value={o.open} max={o.capacity} label={`${o.open} of ${o.capacity} cases`} />
                </li>
              ))}
            </ul>
          </Card>
        ) : (
          <Card title="By channel" note="last 8 weeks"><BarList data={charts.channels} /></Card>
        )}
      </div>
    </>
  );
}

/* ══════════════════════════════════════════════════════════════
   REPORTING VIEW
══════════════════════════════════════════════════════════════ */

async function totals(tx: Tx, user: BusinessUser) {
  const { kpis, reports } = await buildReports(tx, user, "casework", 90);
  return (
    <>
      <SectionTitle note="last 90 days">Summary</SectionTitle>
      <StatGrid>
        {kpis.map((k) => (
          <StatTile key={k.label} icon={BarChart3} label={k.label} value={k.value} href="/reports"
            note={k.label.endsWith("now") ? "right now" : "last 90 days"} />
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
        {reports.filter((r) => ["channel","concern","stage","nation"].includes(r.key)).map((r) => (
          <Card key={r.key} title={r.title} note={r.note}><BarList data={r.data} /></Card>
        ))}
      </div>
    </>
  );
}

/* ══════════════════════════════════════════════════════════════
   TRAINING VIEW
══════════════════════════════════════════════════════════════ */

async function training(tx: Tx, user: BusinessUser) {
  const now = new Date();
  const sessions = await tx.trainingSession.findMany({
    where: { startsAt: { gte: now } }, orderBy: { startsAt: "asc" }, take: 6,
    include: { bookings: { where: { status: "CONFIRMED" }, select: { seats: true } } },
  });
  const invoices = (await tx.invoice.findMany({ where: { status: "ISSUED" }, include: { payments: true }, orderBy: { dueAt: "asc" } }))
    .map((i) => ({ ...i, ...invoiceTotals(i) })).filter((i) => i.balance > 0);
  const waitlist = await tx.booking.count({ where: { status: "WAITLIST" } });
  const owed = invoices.reduce((n,i) => n + i.balance, 0);
  const late = invoices.filter((i) => i.dueAt && i.dueAt < now).reduce((n,i) => n + i.balance, 0);
  const paid = (await tx.payment.aggregate({ _sum: { amountPence: true }, where: { invoice: { status: "ISSUED" } } }))._sum.amountPence ?? 0;
  const { reports } = await buildReports(tx, user, "training", 365);
  return (
    <>
      <SectionTitle note="right now">Overview</SectionTitle>
      <StatGrid>
        <StatTile icon={GraduationCap} label="Sessions coming up"  value={sessions.length} href="/training" />
        <StatTile icon={Users}         label="Seats booked"         value={sessions.flatMap((s) => s.bookings).reduce((n,b) => n+b.seats, 0)} note="on upcoming sessions" href="/training" tone="blue" />
        <StatTile icon={CalendarClock} label="On the waiting list"  value={waitlist} href="/training" tone="amber" />
        <StatTile icon={PoundSterling} label="Still owed"           value={money(owed)} href="/invoices" tone={owed ? "red" : "neutral"} />
      </StatGrid>
      <div className="mb-6 grid gap-5 xl:grid-cols-3">
        <Card title="Invoice money" note="all issued invoices">
          <Donut unit="invoiced" show={money} data={[
            { label: "Paid",        value: paid,        tone: "one"   },
            { label: "Not due yet", value: owed - late, tone: "three" },
            { label: "Overdue",     value: late,        tone: "two"   },
          ]} />
        </Card>
        {reports.filter((r) => r.key !== "attendees").map((r) => (
          <Card key={r.key} title={r.title} note="last 12 months"><BarList data={r.data} /></Card>
        ))}
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        <Card flush title="Upcoming sessions">
          {sessions.length
            ? sessions.map((s) => (
                <RowLink key={s.id} href="/training" title={s.title}
                  sub={`${formatDateTime(s.startsAt)}, ${s.venue}`}
                  end={<span className="text-sm font-medium">{s.bookings.reduce((n,b) => n+b.seats,0)} / {s.capacity}</span>} />
              ))
            : <Empty title="No sessions planned" />}
        </Card>
        <Card flush title="Unpaid invoices">
          {invoices.length
            ? invoices.map((i) => (
                <RowLink key={i.id} href={`/invoices/${i.id}`} title={i.organisation}
                  sub={<>{i.number}, {i.dueAt && i.dueAt < now ? <strong className="text-red-600">overdue since </strong> : "due "}{formatDate(i.dueAt)}</>}
                  end={<strong>{money(i.balance)}</strong>} />
              ))
            : <Empty title="Everything is paid" icon={CheckCircle2} />}
        </Card>
      </div>
    </>
  );
}

/* ══════════════════════════════════════════════════════════════
   SYSTEM VIEW
══════════════════════════════════════════════════════════════ */

async function system(tx: Tx, user: BusinessUser) {
  const since = new Date(new Date().getTime() - 7 * 86_400_000);
  const [active, blocked, drafts, failed, denied, runs] = await Promise.all([
    tx.user.count({ where: { status: "ACTIVE" } }),
    tx.user.count({ where: { status: "BLOCKED" } }),
    tx.formField.count({ where: { status: "DRAFT" } }),
    tx.connectorRun.count({ where: { status: "FAILED", createdAt: { gte: since } } }),
    tx.auditLog.count({ where: { result: "DENIED", createdAt: { gte: since } } }),
    tx.connectorRun.findMany({ orderBy: { createdAt: "desc" }, take: 5 }),
  ]);
  const activity = can(user, "audit.view") ? await activityByDay(tx) : null;
  const { reports } = await buildReports(tx, user, "system", 90);
  return (
    <>
      <SectionTitle note="right now">System health</SectionTitle>
      <StatGrid>
        <StatTile icon={Users}       label="Active accounts"   value={active}  note={`${blocked} blocked`} href="/admin/users" />
        <StatTile icon={FileWarning} label="Draft form fields" value={drafts}  href="/admin/forms"                              tone="amber" />
        <StatTile icon={Plug}        label="Connection errors" value={failed}  note="last 7 days" href="/admin/connections"     tone={failed ? "red" : "neutral"} />
        <StatTile icon={ShieldAlert} label="Refused actions"   value={denied}  note="last 7 days" href="/admin/audit?result=DENIED" tone="blue" />
      </StatGrid>
      <div className="mb-6 grid gap-5 xl:grid-cols-3">
        {activity && (
          <Card title="Activity, last 14 days" note="everything written to the log" className="xl:col-span-2">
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
                sub={`${r.detail} · ${formatDateTime(r.createdAt)}`} />
            ))
          : <Empty title="No runs yet" />}
      </Card>
    </>
  );
}
