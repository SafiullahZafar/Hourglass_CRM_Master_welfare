import type { basicPersonFields } from "@/server/app/access";
import type { Person } from "@/generated/prisma/client";
import { toDateInput } from "@/lib/dates";
import { NATIONS, SAFETY } from "@/lib/options";
import { Check, Choose, Field, FormGrid } from "./form";

export type BasicPerson = Pick<Person, keyof typeof basicPersonFields>;
const v = (value: string | null | undefined) => value ?? "";

export function IdentityFields({ person: p }: { person?: BasicPerson }) {
  return (
    <FormGrid>
      <Field name="firstName" label="First name" defaultValue={v(p?.firstName)} maxLength={80} /><Field name="lastName" label="Last name" defaultValue={v(p?.lastName)} maxLength={80} />
      <Field name="alias" label="Also known as" optional defaultValue={v(p?.alias)} /><Field name="dob" label="Date of birth" type="date" optional defaultValue={p?.dob ? toDateInput(p.dob) : ""} />
      <Field name="phone" label="Phone" optional defaultValue={v(p?.phone)} maxLength={40} /><Field name="email" label="Email" type="email" optional defaultValue={v(p?.email)} />
      <Field name="town" label="Town" optional defaultValue={v(p?.town)} /><Choose name="nation" label="Nation" optional options={NATIONS} defaultValue={v(p?.nation)} />
      <Field name="localAuthority" label="Local authority" optional defaultValue={v(p?.localAuthority)} /><Field name="language" label="Preferred language" optional defaultValue={p?.language ?? "English"} />
      <Field name="organisation" label="Organisation" optional defaultValue={v(p?.organisation)} /><Field name="accessNeeds" label="Access needs" optional defaultValue={v(p?.accessNeeds)} />
    </FormGrid>
  );
}

export function ContactFields({ person: p }: { person?: BasicPerson }) {
  return (
    <FormGrid>
      <Choose name="contactSafety" label="Is it safe to contact them?" options={SAFETY} defaultValue={p?.contactSafety ?? "UNKNOWN"} />
      <Field name="safeChannel" label="Safest way to make contact" optional defaultValue={v(p?.safeChannel)} />
      <Field name="safeWindow" label="Safe times" optional wide defaultValue={v(p?.safeWindow)} hint="For example, weekdays from 10:00 to 12:00" />
      <Field name="contactNote" label="What staff must know first" optional wide defaultValue={v(p?.contactNote)} maxLength={500} />
      <Check name="voicemailAllowed" label="It is safe to leave a voicemail" defaultChecked={p?.voicemailAllowed} wide />
    </FormGrid>
  );
}
