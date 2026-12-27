import { CalendarPlus, CheckCircle2, ChevronLeft, ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Choose, Field, FormDialog, FormGrid } from "@/components/form";
import { FinishTask, MoveTask } from "@/components/work-dialogs";
import { Badge, Card, Empty, LinkButton, PageHeader, PriorityBadge, Table, Tabs, TextLink } from "@/components/ui";
import { addDays, formatDate, formatDateTime, fromLocalInput, toDateInput, toLocalInput } from "@/lib/dates";
import { PRIORITIES, TASK_TYPES } from "@/lib/options";
import { caseScope, taskScope } from "@/server/app/access";
import { addTask } from "@/server/app/actions/tasks";
import type { Search } from "@/server/app/queries";
import { can, requirePermission } from "@/server/auth/session";
import { withBusiness } from "@/server/db";

export const metadata: Metadata = { title: "Calendar and tasks" };
const VIEWS = [["week", "Week"], ["open", "All open"], ["overdue", "Overdue"], ["done", "Finished"]] as const;
const weekday = new Intl.DateTimeFormat("en-GB", { weekday: "short", timeZone: "UTC" });

export default async function TasksPage({ searchParams }: { searchParams: Search }) {
  const user = await requirePermission("task.view");
  const sp = await searchParams;
  const view = VIEWS.find(([v]) => v === sp.view)?.[0] ?? "week";
  const now = new Date();
  const today = toDateInput(now);
  const asked = typeof sp.day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.day) && !Number.isNaN(Date.parse(sp.day)) ? sp.day : today;
  // Calendar days are handled as plain UTC dates, then turned into London times for the query.
  const base = new Date(`${asked}T00:00:00Z`);
  const monday = addDays(-((base.getUTCDay() + 6) % 7), base);
  const days = Array.from({ length: 7 }, (_, i) => addDays(i, monday).toISOString().slice(0, 10));
  const start = fromLocalInput(`${days[0]}T00:00`), end = fromLocalInput(`${addDays(7, monday).toISOString().slice(0, 10)}T00:00`);
  return withBusiness(user.business.id, async (tx) => {
    const scope = taskScope(user);
    const team = can(user, "task.team");
    const filter = view === "week" ? { dueAt: { gte: start, lt: end }, status: { not: "CANCELLED" } } : view === "open" ? { status: "OPEN" } : view === "overdue" ? { status: "OPEN", dueAt: { lt: now } } : { status: { not: "OPEN" } };
    const rows = await tx.task.findMany({ where: { AND: [scope, filter] }, orderBy: { dueAt: view === "done" ? "desc" : "asc" }, take: 200, include: { case: { select: { id: true, reference: true } }, owner: { select: { name: true } } } });
    const overdue = await tx.task.count({ where: { AND: [scope, { status: "OPEN", dueAt: { lt: now } }] } });
    const cases = await tx.case.findMany({ where: { AND: [caseScope(user), { stage: { not: "CLOSED" } }] }, select: { id: true, reference: true, concernType: true }, orderBy: { reference: "desc" }, take: 200 });
    const people = team ? await tx.user.findMany({ where: { type: "EMPLOYEE", status: "ACTIVE", role: { permissions: { has: "task.view" } } }, select: { id: true, name: true }, orderBy: { name: "asc" } }) : [];
    return (
      <>
        <PageHeader title="Calendar and tasks" intro={team ? "Work for the whole team." : "Your callbacks, reviews and reminders."}>
          <FormDialog triggerVariant="primary" trigger={<><CalendarPlus className="size-5" aria-hidden />Add task</>} title="Add a task" action={addTask} submitLabel="Add task">
            <FormGrid>
              <Field name="title" label="What needs doing" wide maxLength={120} /><Choose name="type" label="Type" options={TASK_TYPES} placeholder="Choose a type" /><Field name="dueAt" label="Due" type="datetime-local" />
              <Choose name="priority" label="Priority" options={PRIORITIES} defaultValue="AMBER" /><Choose name="caseId" label="Case" optional options={cases.map((c) => [c.id, `${c.reference}, ${c.concernType.toLowerCase()}`])} />
              {team && <Choose name="ownerId" label="For" optional placeholder="Me" options={people.filter((p) => p.id !== user.id).map((p) => [p.id, p.name])} />}
            </FormGrid>
          </FormDialog>
        </PageHeader>
        <Tabs label="Task view" items={VIEWS.map(([v, label]) => ({ href: `/tasks?view=${v}`, label, active: view === v, count: v === "overdue" ? overdue : undefined }))} />
        {view === "week" ? (
          <>
            <div className="mb-4 flex items-center justify-between gap-3">
              <LinkButton href={`/tasks?day=${addDays(-7, monday).toISOString().slice(0, 10)}`} variant="secondary" small><ChevronLeft className="size-4" aria-hidden />Earlier</LinkButton>
              <h2 className="font-bold">{formatDate(monday)} to {formatDate(addDays(6, monday))}</h2>
              <LinkButton href={`/tasks?day=${addDays(7, monday).toISOString().slice(0, 10)}`} variant="secondary" small>Later<ChevronRight className="size-4" aria-hidden /></LinkButton>
            </div>
            <div className="grid gap-3 lg:grid-cols-7">
              {days.map((d) => {
                const items = rows.filter((t) => toDateInput(t.dueAt) === d);
                return (
                  <section key={d} className={`min-w-0 rounded-2xl border bg-surface p-3 lg:min-h-80 ${d === today ? "border-brand ring-1 ring-brand" : "border-line"} ${items.length ? "" : "max-lg:hidden"}`}>
                    <h3 className="mb-3 flex items-baseline justify-between px-1"><span className="font-semibold">{weekday.format(new Date(`${d}T00:00:00Z`))}</span><span className={d === today ? "rounded-full bg-brand px-2 font-bold text-ink" : "text-muted"}>{Number(d.slice(8))}</span></h3>
                    <ul className="space-y-2">
                      {items.map((t) => {
                        const late = t.status === "OPEN" && t.dueAt < now;
                        const body = <><span className="block text-sm font-bold">{toLocalInput(t.dueAt).slice(11)}{late && ", overdue"}{t.status === "DONE" && ", done"}</span><span className="block text-sm">{t.title}</span>{team && <span className="mt-1 block text-sm text-muted">{t.owner.name}</span>}</>;
                        const style = `block break-words rounded-xl px-2.5 py-2 ${late ? "bg-red-100 text-red-900" : t.status === "DONE" ? "bg-zinc-100" : "bg-brand-soft"}`;
                        return <li key={t.id}>{t.case ? <Link href={`/cases/${t.case.id}?tab=${can(user, "case.detail") ? "tasks" : "overview"}`} className={`${style} hover:ring-2 hover:ring-brand`}>{body}</Link> : <div className={style}>{body}</div>}</li>;
                      })}
                    </ul>
                  </section>
                );
              })}
            </div>
            {!rows.length && <Card className="mt-3 lg:hidden"><Empty title="Nothing this week" icon={CheckCircle2} /></Card>}
          </>
        ) : (
          <Card flush>
            <Table caption="Tasks" columns={["Task", "Due", { label: "Priority", hide: "lg" }, { label: "Owner", hide: "lg" }, { label: "Action", hidden: true, end: true }]} empty={<Empty title={view === "overdue" ? "Nothing is overdue" : "No tasks here"} icon={CheckCircle2} />}
              rows={rows.map((t) => ({ key: t.id, cells: [
                <span key="t"><span className="font-semibold">{t.title}</span><span className="block text-sm text-muted">{t.resolution ?? t.type}{t.case && <> · <TextLink href={`/cases/${t.case.id}`}>{t.case.reference}</TextLink></>}</span></span>,
                <span key="d">{formatDateTime(t.dueAt)}{t.status === "OPEN" && t.dueAt < now && <span className="mt-1 block"><Badge tone="red">Overdue</Badge></span>}</span>, <PriorityBadge key="p" value={t.priority} />, t.owner.name,
                t.status === "OPEN" ? <span key="a" className="flex flex-wrap justify-end gap-1"><MoveTask id={t.id} title={t.title} dueAt={toLocalInput(t.dueAt)} /><FinishTask id={t.id} title={t.title} /></span> : <Badge key="a" tone={t.status === "DONE" ? "green" : "neutral"}>{t.status === "DONE" ? "Done" : "Cancelled"}</Badge>,
              ] }))} />
          </Card>
        )}
      </>
    );
  });
}
