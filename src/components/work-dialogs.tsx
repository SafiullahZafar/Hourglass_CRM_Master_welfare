import { PRIORITIES, REFERRAL_STATUSES, REFERRAL_TYPES, type Option } from "@/lib/options";
import { updateReferral } from "@/server/app/actions/cases";
import { finishTask, moveTask } from "@/server/app/actions/tasks";
import { Area, Choose, Field, FormDialog, FormGrid } from "./form";

export function FinishTask({ id, title }: { id: string; title: string }) {
  return (
    <FormDialog small trigger="Finish" title={title} action={finishTask} submitLabel="Save">
      <input type="hidden" name="id" value={id} />
      <Choose name="status" label="What happened?" options={[["DONE", "It is done"], ["CANCELLED", "It is no longer needed"]]} />
      <Area name="resolution" label="Short note" maxLength={500} />
    </FormDialog>
  );
}

export function MoveTask({ id, title, dueAt }: { id: string; title: string; dueAt: string }) {
  return (
    <FormDialog small triggerVariant="ghost" trigger="Move" title={`Move: ${title}`} action={moveTask} submitLabel="Move task">
      <input type="hidden" name="id" value={id} /><Field name="dueAt" label="New date and time" type="datetime-local" defaultValue={dueAt} />
    </FormDialog>
  );
}

export function ReferralFields({ agencies }: { agencies: Option[] }) {
  return (
    <FormGrid>
      <Choose name="type" label="Type" options={REFERRAL_TYPES} placeholder="Choose a type" hint="MARAC is a Multi-Agency Risk Assessment Conference." />
      <Choose name="agencyId" label="Agency" options={agencies} optional />
      <Choose name="priority" label="Priority" options={PRIORITIES} defaultValue="AMBER" /><Field name="dueAt" label="Expect a reply by" type="date" />
      <Area name="reason" label="Reason" maxLength={1000} />
    </FormGrid>
  );
}

export function UpdateReferral({ id, status, outcome }: { id: string; status: string; outcome: string | null }) {
  return (
    <FormDialog small trigger="Update" title="Update referral" action={updateReferral} submitLabel="Save">
      <input type="hidden" name="id" value={id} />
      <Choose name="status" label="Status" options={REFERRAL_STATUSES} defaultValue={status} /><Area name="outcome" label="What did they say?" optional defaultValue={outcome ?? ""} maxLength={1000} />
    </FormDialog>
  );
}
