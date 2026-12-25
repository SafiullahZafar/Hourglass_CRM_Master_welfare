import { Clock, Mail, MapPin, Pencil, Plus, UserCheck } from "lucide-react";
import type { Metadata } from "next";
import { Check, Choose, Field, Filters, FormDialog, FormGrid } from "@/components/form";
import { Badge, Card, Empty, PageHeader } from "@/components/ui";
import type { Agency } from "@/generated/prisma/client";
import { daysSince, formatDate } from "@/lib/dates";
import { NATIONS, type Option } from "@/lib/options";
import { saveAgency } from "@/server/app/actions/operations";
import { pickOne, type Search } from "@/server/app/queries";
import { can, requirePermission } from "@/server/auth/session";
import { withBusiness } from "@/server/db";

export const metadata: Metadata = { title: "Referral directory" };

function AgencyFields({ agency: a }: { agency?: Agency }) {
  return (
    <>
      {a && <input type="hidden" name="id" value={a.id} />}
      <FormGrid>
        <Field name="name" label="Name" wide defaultValue={a?.name} maxLength={120} /><Field name="service" label="Service" defaultValue={a?.service} maxLength={120} /><Choose name="nation" label="Nation" options={NATIONS} defaultValue={a?.nation} />
        <Field name="area" label="Area covered" defaultValue={a?.area} maxLength={120} /><Field name="hours" label="Opening hours" defaultValue={a?.hours} maxLength={120} />
        <Field name="contact" label="Contact" defaultValue={a?.contact} /><Field name="eligibility" label="Who can use it" defaultValue={a?.eligibility} maxLength={300} />
        <Check name="active" label="Can be used for new referrals" defaultChecked={a?.active ?? true} wide />
      </FormGrid>
    </>
  );
}

export default async function DirectoryPage({ searchParams }: { searchParams: Search }) {
  const user = await requirePermission("directory.view");
  const sp = await searchParams;
  return withBusiness(user.business.id, async (tx) => {
    const services: Option[] = (await tx.agency.findMany({ distinct: ["service"], select: { service: true }, orderBy: { service: "asc" } })).map((s) => [s.service, s.service]);
    const nation = pickOne(sp.nation, NATIONS), service = pickOne(sp.service, services);
    const edit = can(user, "directory.edit");
    const agencies = await tx.agency.findMany({ where: { nation, service }, orderBy: [{ active: "desc" }, { name: "asc" }] });
    return (
      <>
        <PageHeader title="Referral directory" intro="Organisations that can help. Check the details are recent before you share them.">
          {edit && <FormDialog triggerVariant="primary" trigger={<><Plus className="size-5" aria-hidden />Add agency</>} title="Add an agency" action={saveAgency} submitLabel="Save agency"><AgencyFields /></FormDialog>}
        </PageHeader>
        <Filters items={[{ name: "nation", label: "Nation", value: nation, options: NATIONS }, { name: "service", label: "Service", value: service, options: services }]} />
        {agencies.length ? (
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {agencies.map((a) => {
              const old = daysSince(a.verifiedAt) > 365;
              return (
                <li key={a.id} className={`flex flex-col rounded-2xl border border-line bg-white p-5 shadow-card ${a.active ? "" : "bg-slate-50"}`}>
                  <div className="mb-1 flex items-start justify-between gap-3"><h2 className="text-lg font-bold leading-snug">{a.name}</h2>{!a.active && <Badge>Not in use</Badge>}</div>
                  <p className="mb-4 font-semibold text-teal">{a.service}</p>
                  <ul className="flex-1 space-y-2 text-muted">
                    <li className="flex gap-2.5"><MapPin className="mt-1 size-4 shrink-0" aria-hidden />{a.area}, {a.nation}</li><li className="flex gap-2.5"><Clock className="mt-1 size-4 shrink-0" aria-hidden />{a.hours}</li>
                    <li className="flex gap-2.5"><Mail className="mt-1 size-4 shrink-0" aria-hidden /><span className="min-w-0 break-words">{a.contact}</span></li><li className="flex gap-2.5"><UserCheck className="mt-1 size-4 shrink-0" aria-hidden />{a.eligibility}</li>
                  </ul>
                  <div className="mt-5 flex items-center justify-between gap-3 border-t border-line pt-4"><Badge tone={old ? "amber" : "green"}>{old ? "Old, checked" : "Checked"} {formatDate(a.verifiedAt)}</Badge>
                    {edit && <FormDialog small trigger={<><Pencil className="size-4" aria-hidden />Edit</>} title={`Edit ${a.name}`} intro="Saving marks the details as checked today." action={saveAgency} submitLabel="Save agency"><AgencyFields agency={a} /></FormDialog>}</div>
                </li>
              );
            })}
          </ul>
        ) : <Card><Empty title="No agencies match">{edit ? "Add the first one, or clear the filters." : "Clear the filters, or ask a lead to add one."}</Empty></Card>}
      </>
    );
  });
}
