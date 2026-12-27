import { CalendarDays, MapPin, Package, Plus, Users } from "lucide-react";
import type { Metadata } from "next";
import { Choose, Field, Filters, FormDialog, FormGrid } from "@/components/form";
import { Badge, Card, Empty, PageHeader, StatGrid, StatTile } from "@/components/ui";
import { formatDateTime } from "@/lib/dates";
import { NATIONS, type Option } from "@/lib/options";
import { addActivity, changeResources } from "@/server/app/actions/operations";
import { pickOne, type Search } from "@/server/app/queries";
import { requirePermission } from "@/server/auth/session";
import { withBusiness } from "@/server/db";

export const metadata: Metadata = { title: "Events and resources" };
const TYPES: Option[] = ["Outreach", "Drop-in", "Conference", "Media", "Workshop"].map((t) => [t, t]);

export default async function ActivitiesPage({ searchParams }: { searchParams: Search }) {
  const user = await requirePermission("activity.manage");
  const sp = await searchParams;
  const nation = pickOne(sp.nation, NATIONS), type = pickOne(sp.type, TYPES);
  const rows = await withBusiness(user.business.id, (tx) => tx.activity.findMany({ where: { nation, type }, orderBy: { startsAt: "desc" }, include: { resources: { orderBy: { createdAt: "asc" } } } }));
  const given = (list: { resource: string; change: number }[]) => [...list.reduce((m, r) => m.set(r.resource, (m.get(r.resource) ?? 0) + r.change), new Map<string, number>())];
  return (
    <>
      <PageHeader title="Events and resources" intro="Where the team has been, how many people came and what was handed out.">
        <FormDialog triggerVariant="primary" trigger={<><Plus className="size-5" aria-hidden />Add event</>} title="Add an event" action={addActivity} submitLabel="Add event">
          <FormGrid><Field name="title" label="Title" wide maxLength={120} /><Choose name="type" label="Type" options={TYPES} /><Choose name="nation" label="Nation" options={NATIONS} /><Field name="location" label="Place" /><Field name="startsAt" label="Date and time" type="datetime-local" /><Field name="attendees" label="People who came" type="number" min={0} defaultValue={0} /></FormGrid>
        </FormDialog>
      </PageHeader>
      <StatGrid><StatTile icon={CalendarDays} label="Events" value={rows.length} /><StatTile icon={Users} label="People who came" value={rows.reduce((n, a) => n + a.attendees, 0)} tone="blue" /><StatTile icon={Package} label="Resources given out" value={rows.flatMap((a) => a.resources).reduce((n, r) => n + r.change, 0)} tone="green" /></StatGrid>
      <Filters items={[{ name: "type", label: "Type", value: type, options: TYPES }, { name: "nation", label: "Nation", value: nation, options: NATIONS }]} />
      {rows.length ? (
        <ul className="grid gap-4 lg:grid-cols-2">
          {rows.map((a) => (
            <li key={a.id} className="flex flex-col rounded-2xl border border-line bg-surface p-5 shadow-card">
              <div className="mb-2 flex items-start justify-between gap-3"><h2 className="text-lg font-bold">{a.title}</h2><Badge tone="teal">{a.type}</Badge></div>
              <p className="flex items-center gap-2 text-muted"><CalendarDays className="size-4" aria-hidden />{formatDateTime(a.startsAt)}</p><p className="mt-1 flex items-center gap-2 text-muted"><MapPin className="size-4" aria-hidden />{a.location}, {a.nation}</p><p className="mt-1 flex items-center gap-2 text-muted"><Users className="size-4" aria-hidden />{a.attendees} people</p>
              <div className="mt-4 flex flex-1 flex-wrap items-end justify-between gap-3 border-t border-line pt-4">
                <span className="flex flex-wrap gap-2">{given(a.resources).map(([name, n]) => <Badge key={name} icon={Package}>{n} × {name}</Badge>)}{!a.resources.length && <span className="text-muted">Nothing handed out</span>}</span>
                <FormDialog small trigger="Record resources" title={`Resources: ${a.title}`} intro="To correct a count, enter a minus number. The history is kept." action={changeResources} submitLabel="Save"><input type="hidden" name="activityId" value={a.id} /><FormGrid><Field name="resource" label="Resource" defaultValue="Leaflet" maxLength={80} /><Field name="change" label="How many" type="number" hint="For example 20, or -2 to correct" /><Field name="reason" label="Reason" wide defaultValue="Handed out at the event" maxLength={300} /></FormGrid></FormDialog>
              </div>
            </li>
          ))}
        </ul>
      ) : <Card><Empty title="No events here" icon={CalendarDays} /></Card>}
    </>
  );
}
