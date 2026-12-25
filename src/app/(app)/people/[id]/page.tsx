import { AlertTriangle, Ban, CheckCircle2, HelpCircle, Pencil, Plus } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Choose, Field, FormDialog, FormGrid } from "@/components/form";
import { ContactFields, IdentityFields } from "@/components/person-fields";
import { PersonPicker } from "@/components/person-picker";
import { Badge, Card, Details, Empty, Notice, PageHeader, RowLink, StageBadge, Tabs, TextLink } from "@/components/ui";
import { formatDate, formatDateTime } from "@/lib/dates";
import { labelOf, SAFETY } from "@/lib/options";
import { basicPersonFields, caseScope, interactionScope, personScope, sensitiveFields } from "@/server/app/access";
import { addConsent, addRelationship, updateContact, updateIdentity, updateSensitive } from "@/server/app/actions/people";
import { fullName, isUuid, type Search } from "@/server/app/queries";
import { writeAudit } from "@/server/audit";
import { can, requirePermission } from "@/server/auth/session";
import { withBusiness } from "@/server/db";
import { getRequestInfo } from "@/server/request";

export const metadata: Metadata = { title: "Person record" };
const TABS = [["profile", "Profile"], ["history", "History"], ["relationships", "Relationships"], ["consent", "Consent"]] as const;

export default async function PersonPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Search }) {
  const user = await requirePermission("person.view");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const wanted = (await searchParams).tab;
  const tab = TABS.find(([t]) => t === wanted)?.[0] ?? "profile";
  const request = await getRequestInfo();
  return withBusiness(user.business.id, async (tx) => {
    const scope = personScope(user);
    const person = await tx.person.findFirst({ where: { AND: [{ id }, scope] }, select: basicPersonFields });
    if (!person) notFound();
    const sensitive = can(user, "person.sensitive") ? await tx.person.findUniqueOrThrow({ where: { id }, select: sensitiveFields }) : null;
    await writeAudit(tx, request, { businessId: user.business.id, userId: user.actorId, action: "person.view", targetType: "Person", targetId: id, result: "SUCCESS" });
    const edit = can(user, "person.edit");
    const hidden = <input type="hidden" name="id" value={id} />;
    const [tone, icon] = ({ SAFE: ["green", CheckCircle2], RESTRICTED: ["amber", AlertTriangle], PROHIBITED: ["red", Ban] } as const)[person.contactSafety as "SAFE"] ?? (["neutral", HelpCircle] as const);
    const cases = await tx.case.findMany({ where: { AND: [caseScope(user), { participants: { some: { personId: id } } }] }, orderBy: { openedAt: "desc" }, include: { participants: { where: { personId: id }, select: { role: true } } } });
    const interactions = tab === "history" ? await tx.interaction.findMany({ where: { AND: [interactionScope(user), { personId: id }] }, orderBy: { receivedAt: "desc" }, take: 50 }) : [];
    const consents = tab === "consent" ? await tx.consentEvent.findMany({ where: { personId: id }, orderBy: { createdAt: "desc" } }) : [];
    const name = { select: { id: true, firstName: true, lastName: true } };
    const relations = tab === "relationships" ? await tx.relationship.findMany({ where: { OR: [{ fromId: id, to: scope }, { toId: id, from: scope }] }, include: { from: name, to: name } }) : [];
    return (
      <>
        <PageHeader title={fullName(person)} back={["/people", "People"]} intro={[person.dob && `Born ${formatDate(person.dob)}`, person.town, person.nation].filter(Boolean).join(", ") || "Few details recorded"} />
        <Notice tone={tone} icon={icon} title={labelOf(SAFETY, person.contactSafety)}>
          {[person.contactNote, person.safeWindow && `Safe times: ${person.safeWindow}.`, person.safeChannel && `Use: ${person.safeChannel}.`, person.contactSafety !== "PROHIBITED" && (person.voicemailAllowed ? "Voicemail is allowed." : "Do not leave a voicemail.")].filter(Boolean).join(" ")}
        </Notice>
        <Tabs label="Person record" items={TABS.map(([t, label]) => ({ href: `/people/${id}?tab=${t}`, label, active: tab === t }))} />
        {tab === "profile" && (
          <div className="grid items-start gap-6 xl:grid-cols-2">
            <Card title="Details" action={edit && <FormDialog small trigger={<><Pencil className="size-4" aria-hidden />Edit</>} title="Edit details" action={updateIdentity} submitLabel="Save">{hidden}<IdentityFields person={person} /></FormDialog>}>
              <Details items={[["Also known as", person.alias], ["Phone", person.phone], ["Email", person.email], ["Local authority", person.localAuthority], ["Language", person.language], ["Access needs", person.accessNeeds], ["Organisation", person.organisation]]} />
            </Card>
            <div className="space-y-6">
              <Card title="Contact safety" action={edit && <FormDialog small trigger={<><Pencil className="size-4" aria-hidden />Edit</>} title="Edit contact safety" action={updateContact} submitLabel="Save">{hidden}<ContactFields person={person} /></FormDialog>}>
                <Details items={[["Status", labelOf(SAFETY, person.contactSafety)], ["Safest way", person.safeChannel], ["Safe times", person.safeWindow], ["Voicemail", person.voicemailAllowed ? "Allowed" : "Not allowed"]]} />
              </Card>
              {sensitive && (
                <Card title="Sensitive details" note="Every view is logged" action={<FormDialog small trigger={<><Pencil className="size-4" aria-hidden />Edit</>} title="Edit sensitive details" action={updateSensitive} submitLabel="Save">{hidden}
                  <FormGrid><Field name="gender" label="Gender" optional defaultValue={sensitive.gender ?? ""} /><Field name="ethnicity" label="Ethnicity" optional defaultValue={sensitive.ethnicity ?? ""} /><Field name="medical" label="Medical conditions" optional wide defaultValue={sensitive.medical ?? ""} /><Field name="careNeeds" label="Care needs" optional wide defaultValue={sensitive.careNeeds ?? ""} /><Field name="nextOfKin" label="Next of kin" optional defaultValue={sensitive.nextOfKin ?? ""} /><Field name="powerOfAttorney" label="Power of attorney" optional defaultValue={sensitive.powerOfAttorney ?? ""} /></FormGrid></FormDialog>}>
                  <Details items={[["Gender", sensitive.gender], ["Ethnicity", sensitive.ethnicity], ["Medical conditions", sensitive.medical], ["Care needs", sensitive.careNeeds], ["Next of kin", sensitive.nextOfKin], ["Power of attorney", sensitive.powerOfAttorney]]} />
                </Card>
              )}
            </div>
          </div>
        )}
        {tab === "history" && (
          <div className="grid items-start gap-6 xl:grid-cols-2">
            <Card flush title="Cases">{cases.length ? cases.map((c) => <RowLink key={c.id} href={`/cases/${c.id}`} title={`${c.reference}, ${c.concernType.toLowerCase()}`} sub={`${c.participants.map((p) => p.role).join(", ")}, opened ${formatDate(c.openedAt)}`} end={<StageBadge value={c.stage} />} />) : <Empty title="No cases you can see" />}</Card>
            <Card flush title="Interactions">{interactions.length ? <ul>{interactions.map((i) => <li key={i.id} className="border-b border-line px-5 py-3.5 last:border-0"><p className="text-sm text-muted">{formatDateTime(i.receivedAt)}, {i.channel}</p><p>{i.summary}</p></li>)}</ul> : <Empty title="No interactions you can see" />}</Card>
          </div>
        )}
        {tab === "relationships" && (
          <Card flush title="Relationships" action={edit && <FormDialog small trigger={<><Plus className="size-4" aria-hidden />Add</>} title="Add a relationship" action={addRelationship} submitLabel="Add">{hidden}<Field name="type" label={`${person.firstName} is the…`} hint="For example, mother of, carer for, neighbour of" maxLength={80} /><PersonPicker name="otherId" label="Other person" /></FormDialog>}>
            {relations.length ? <ul>{relations.map((r) => <li key={r.id} className="flex flex-wrap items-center gap-2 border-b border-line px-5 py-4 last:border-0"><TextLink href={`/people/${r.from.id}`}>{fullName(r.from)}</TextLink><Badge>{r.type.toLowerCase()}</Badge><TextLink href={`/people/${r.to.id}`}>{fullName(r.to)}</TextLink></li>)}</ul> : <Empty title="No relationships recorded" />}
          </Card>
        )}
        {tab === "consent" && (
          <Card flush title="Consent history" note="Entries are added, never changed" action={edit && <FormDialog small trigger={<><Plus className="size-4" aria-hidden />Record</>} title="Record consent" action={addConsent} submitLabel="Save">{hidden}<Field name="purpose" label="What is it for?" hint="For example, sharing with partner agencies" maxLength={120} /><Choose name="status" label="Decision" options={[["GIVEN", "Given"], ["DECLINED", "Declined"], ["WITHDRAWN", "Withdrawn"]]} placeholder="Choose the decision" /><Field name="note" label="Note" optional maxLength={500} /></FormDialog>}>
            {consents.length ? <ul>{consents.map((c) => <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4 last:border-0"><span><span className="font-semibold">{c.purpose}</span><span className="block text-sm text-muted">{formatDateTime(c.createdAt)}, recorded by {c.recordedBy}{c.note && `. ${c.note}`}</span></span><Badge tone={c.status === "GIVEN" ? "green" : "red"} icon={c.status === "GIVEN" ? CheckCircle2 : Ban}>{c.status[0] + c.status.slice(1).toLowerCase()}</Badge></li>)}</ul> : <Empty title="No consent recorded" />}
          </Card>
        )}
      </>
    );
  });
}
