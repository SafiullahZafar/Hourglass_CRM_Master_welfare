import { CalendarDays, MapPin, Plus, User } from "lucide-react";
import type { Metadata } from "next";
import { ActionForm, Area, Check, Field, FormDialog, FormGrid } from "@/components/form";
import { Badge, Card, Empty, Meter, PageHeader, Table, Tabs, Two } from "@/components/ui";
import { formatDateTime } from "@/lib/dates";
import { money } from "@/lib/options";
import { addBooking, addSession, changeBooking, createAgreement, recordAttendance } from "@/server/app/actions/operations";
import type { Search } from "@/server/app/queries";
import { requirePermission } from "@/server/auth/session";
import { withBusiness } from "@/server/db";

export const metadata: Metadata = { title: "Training" };

export default async function TrainingPage({ searchParams }: { searchParams: Search }) {
  const user = await requirePermission("training.manage");
  const past = (await searchParams).view === "past";
  const now = new Date();
  return withBusiness(user.business.id, async (tx) => {
    const sessions = await tx.trainingSession.findMany({ where: { endsAt: past ? { lt: now } : { gte: now } }, orderBy: { startsAt: past ? "desc" : "asc" }, include: { bookings: { orderBy: { createdAt: "asc" }, include: { agreement: { select: { reference: true } } } } } });
    return (
      <>
        <PageHeader title="Training" intro="Sessions, seats and attendance. Training contacts are kept apart from safeguarding records.">
          <FormDialog triggerVariant="primary" trigger={<><Plus className="size-5" aria-hidden />Add session</>} title="Add a training session" action={addSession} submitLabel="Add session">
            <FormGrid><Field name="title" label="Title" wide maxLength={120} /><Field name="trainer" label="Trainer" /><Field name="venue" label="Venue, or online" /><Field name="startsAt" label="Starts" type="datetime-local" /><Field name="endsAt" label="Ends" type="datetime-local" /><Field name="capacity" label="Seats" type="number" min={1} defaultValue={20} /><Field name="pricePence" label="Price per seat (£)" inputMode="decimal" defaultValue="25.00" /></FormGrid>
          </FormDialog>
        </PageHeader>
        <Tabs label="Sessions" items={[{ href: "/training", label: "Upcoming", active: !past }, { href: "/training?view=past", label: "Past", active: past }]} />
        <div className="space-y-6">
          {!sessions.length && <Card><Empty title={past ? "No past sessions" : "No sessions planned"} icon={CalendarDays} /></Card>}
          {sessions.map((s) => {
            const taken = s.bookings.filter((b) => b.status === "CONFIRMED").reduce((n, b) => n + b.seats, 0);
            return (
              <Card key={s.id} flush title={s.title} action={
                <FormDialog small trigger="Book seats" title={`Book: ${s.title}`} intro={`${s.capacity - taken} of ${s.capacity} seats are free, at ${money(s.pricePence)} each.`} action={addBooking} submitLabel="Book seats"><input type="hidden" name="sessionId" value={s.id} />
                  <FormGrid><Field name="organisation" label="Organisation" wide maxLength={120} /><Field name="contactName" label="Contact name" /><Field name="contactEmail" label="Contact email" type="email" /><Field name="seats" label="Seats" type="number" min={1} defaultValue={1} /><Check name="waitlist" label="Use the waiting list if it is full" wide /></FormGrid></FormDialog>}>
                <div className="flex flex-wrap items-center gap-x-8 gap-y-2 border-b border-line bg-slate-50 px-5 py-3 text-muted">
                  <span className="flex items-center gap-2"><CalendarDays className="size-4" aria-hidden />{formatDateTime(s.startsAt)}</span><span className="flex items-center gap-2"><MapPin className="size-4" aria-hidden />{s.venue}</span><span className="flex items-center gap-2"><User className="size-4" aria-hidden />{s.trainer}</span>
                  <span className="text-navy"><Meter value={taken} max={s.capacity} label={`${taken} of ${s.capacity} seats taken`} /></span>
                </div>
                <Table caption={`Bookings for ${s.title}`} columns={["Organisation", { label: "Contact", hide: "lg" }, "Seats", { label: "Status", hide: "md" }, { label: "Action", hidden: true, end: true }]} empty={<p className="px-5 py-6 text-muted">No bookings yet.</p>}
                  rows={s.bookings.map((b) => ({ key: b.id, cells: [
                    <Two key="o" sub={b.reference}>{b.organisation}</Two>, <Two key="c" sub={b.contactEmail}>{b.contactName}</Two>, <Two key="s" sub={b.attended !== null && `${b.attended} attended`}>{b.seats}</Two>,
                    <Badge key="b" tone={b.status === "CONFIRMED" ? "green" : b.status === "WAITLIST" ? "amber" : "neutral"}>{b.status === "CONFIRMED" ? "Confirmed" : b.status === "WAITLIST" ? "Waiting list" : "Cancelled"}</Badge>,
                    <span key="a" className="flex flex-wrap items-start justify-end gap-2">
                      {b.status === "CONFIRMED" && s.startsAt < now && <FormDialog small trigger="Attendance" title={`Attendance: ${b.organisation}`} action={recordAttendance} submitLabel="Save"><input type="hidden" name="id" value={b.id} /><Field name="attended" label={`How many of ${b.seats} came?`} type="number" min={0} max={b.seats} defaultValue={b.attended ?? b.seats} /></FormDialog>}
                      {b.status === "CONFIRMED" && !b.agreement && <FormDialog small trigger="Create agreement" title="Create a service agreement" intro={`${b.seats} seats at ${money(s.pricePence)}, total ${money(b.seats * s.pricePence)}.`} action={createAgreement} submitLabel="Create agreement"><input type="hidden" name="bookingId" value={b.id} /><Area name="deliverables" label="What will be provided" defaultValue="One training session with handouts and an attendance record" maxLength={1000} /></FormDialog>}
                      {b.status === "WAITLIST" && <ActionForm action={changeBooking} small variant="secondary" submitLabel="Confirm seats" className="space-y-2"><input type="hidden" name="id" value={b.id} /><input type="hidden" name="change" value="PROMOTE" /></ActionForm>}
                      {b.status !== "CANCELLED" && !b.agreement && <ActionForm action={changeBooking} small variant="ghost" submitLabel="Cancel" className="space-y-2"><input type="hidden" name="id" value={b.id} /><input type="hidden" name="change" value="CANCEL" /></ActionForm>}
                      {b.agreement && <span className="text-sm text-muted">{b.agreement.reference}</span>}
                    </span>,
                  ] }))} />
              </Card>
            );
          })}
        </div>
      </>
    );
  });
}
