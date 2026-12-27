"use client";

import { useState } from "react";
import { CHANNELS, CONCERNS, DIRECTIONS, ENQUIRY_TYPES, NATIONS, PRIORITIES, SAFETY, YES_NO_UNKNOWN, type Option } from "@/lib/options";
import { logInteraction } from "@/server/app/actions/intake";
import { ActionForm, Area, Check, Choose, Field, FormGrid } from "./form";
import { PersonPicker } from "./person-picker";

type Props = {
  submissionKey: string; receivedAt: string; item?: { id: string; channel: string; summary: string }; cases: Option[]; caseId?: string; intake: boolean;
  custom: { key: string; label: string; type: string; options: string[]; required: boolean }[];
};

function Step({ number, title, note, children }: { number: number; title: string; note: string; children: React.ReactNode }) {
  return (
    <fieldset className="rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6">
      <legend className="sr-only">{title}</legend>
      <div className="mb-5 flex items-center gap-3.5" aria-hidden>
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand text-ink font-bold">{number}</span>
        <span><span className="block text-xl font-bold">{title}</span><span className="text-muted">{note}</span></span>
      </div>
      <FormGrid>{children}</FormGrid>
    </fieldset>
  );
}

function Pick({ name, value, onChange, options }: { name: string; value: string; onChange: (v: string) => void; options: [string, string, string][] }) {
  return (
    <div className="grid gap-3 sm:col-span-2 sm:grid-cols-3">
      {options.map(([v, label, hint]) => (
        <label key={v} className="flex cursor-pointer gap-3 rounded-xl border border-line p-4 hover:border-brand has-checked:border-brand has-checked:bg-brand-soft transition-all">
          <input type="radio" name={name} value={v} checked={value === v} onChange={() => onChange(v)} className="mt-1 size-4 shrink-0 accent-ink" />
          <span><span className="block font-semibold">{label}</span><span className="text-sm text-muted">{hint}</span></span>
        </label>
      ))}
    </div>
  );
}

export function InteractionForm({ submissionKey, receivedAt, item, cases, caseId, intake, custom }: Props) {
  const [remit, setRemit] = useState("YES");
  const [who, setWho] = useState(caseId ? "EXISTING" : "ANONYMOUS");
  const [outcome, setOutcome] = useState(intake && !caseId ? "INTERACTION_ONLY" : "LINK");
  return (
    <ActionForm action={logInteraction} submitLabel="Save interaction" className="space-y-6">
      <input type="hidden" name="submissionKey" value={submissionKey} />
      {item && <input type="hidden" name="inboxItemId" value={item.id} />}
      <Step number={1} title="The contact" note="How and when it happened">
        <Choose name="channel" label="Channel" options={CHANNELS} defaultValue={item?.channel ?? "Telephone"} />
        <Choose name="direction" label="Direction" options={DIRECTIONS} />
        <Field name="receivedAt" label="Date and time" type="datetime-local" defaultValue={receivedAt} />
        <Choose name="enquiryType" label="Type of enquiry" options={ENQUIRY_TYPES} placeholder="Choose a type" />
        <Choose name="domesticAbuse" label="Is this domestic abuse?" options={YES_NO_UNKNOWN} placeholder="Choose an answer" />
        <Choose name="remit" label="Is this something we can help with?" options={[["YES", "Yes, within our remit"], ["NO", "No, outside our remit"]]} value={remit} onChange={(e) => setRemit(e.target.value)} />
        {remit === "NO" && <Area name="outsideRemitReason" label="Why is it outside our remit?" maxLength={500} />}
      </Step>
      <Step number={2} title="The person" note="Search first, so nobody is added twice">
        <Pick name="who" value={who} onChange={setWho} options={[["ANONYMOUS", "Not given", "Keep it anonymous"], ["EXISTING", "Already known", "Find their record"], ...(intake ? [["NEW", "New person", "Add a short record"] as [string, string, string]] : [])]} />
        {who === "EXISTING" && <PersonPicker name="personId" label="Find the person" />}
        {who === "NEW" && (
          <>
            <Field name="firstName" label="First name" maxLength={80} /><Field name="lastName" label="Last name" maxLength={80} />
            <Field name="phone" label="Phone" optional maxLength={40} />
            <Choose name="contactSafety" label="Is it safe to contact them?" options={SAFETY} />
            <Field name="contactNote" label="Anything to know before contact" optional wide maxLength={500} hint="For example, who might answer the phone" />
          </>
        )}
        <Choose name="nation" label="Nation" options={NATIONS} optional />
      </Step>
      <Step number={3} title="What was said" note="Write facts, in plain words">
        <Area name="summary" label="Summary" rows={5} defaultValue={item?.summary} />
        <Area name="advice" label="Advice or information given" optional />
        {custom.map((f) => {
          const shared = { name: `custom.${f.key}`, label: f.label, optional: !f.required };
          return f.type === "SELECT" ? <Choose key={f.key} {...shared} options={f.options.map((o) => [o, o])} placeholder="Choose an answer" />
            : f.type === "CHECKBOX" ? <Check key={f.key} name={shared.name} label={f.label} />
            : <Field key={f.key} {...shared} type={f.type === "NUMBER" ? "number" : f.type === "DATE" ? "date" : "text"} />;
        })}
      </Step>
      <Step number={4} title="What happens next" note="A call never creates a case by itself. You decide.">
        <Pick name="outcome" value={outcome} onChange={setOutcome} options={[
          ...(intake ? [["INTERACTION_ONLY", "Just save it", "Advice was enough"] as [string, string, string]] : []),
          ["LINK", "Add to a case", "It belongs to an open case"],
          ...(intake ? [["CREATE", "Create a case", "It needs follow-up"] as [string, string, string]] : []),
        ]} />
        {outcome === "LINK" && <Choose name="caseId" label="Case" options={cases} placeholder="Choose the case" defaultValue={caseId ?? ""} wide />}
        {outcome === "CREATE" && (
          <>
            <Choose name="concernType" label="Main concern" options={CONCERNS} placeholder="Choose the concern" />
            <Choose name="priority" label="Priority" options={PRIORITIES} placeholder="Choose the priority" />
            <Check name="casework" label="Ask for casework" hint="Adds the case to the lead's waiting list" />
          </>
        )}
        {outcome !== "INTERACTION_ONLY" && <Check name="safeguarding" label="Record an adult safeguarding referral" hint="Kept as a record. Nothing is sent." />}
        <Field name="callbackAt" label="Call back on" type="datetime-local" optional hint="Only when it is recorded as safe to contact the person" />
      </Step>
    </ActionForm>
  );
}
