import { Plus } from "lucide-react";
import type { Metadata } from "next";
import { ActionForm, Area, Check, Choose, Field, FormDialog } from "@/components/form";
import { Badge, Card, Empty, PageHeader, Table, Two } from "@/components/ui";
import type { Option } from "@/lib/options";
import { labelOf } from "@/lib/options";
import { addField, setFieldStatus } from "@/server/app/actions/admin";
import { requirePermission } from "@/server/auth/session";
import { withBusiness } from "@/server/db";

export const metadata: Metadata = { title: "Form fields" };
const TYPES: Option[] = [["TEXT", "Short text"], ["NUMBER", "Number"], ["DATE", "Date"], ["CHECKBOX", "Tick box"], ["SELECT", "List of options"]];

export default async function FormsPage() {
  const user = await requirePermission("form.manage");
  const fields = await withBusiness(user.business.id, (tx) => tx.formField.findMany({ orderBy: [{ position: "asc" }, { createdAt: "asc" }] }));
  return (
    <>
      <PageHeader title="Form fields" intro="Add your own questions to the interaction form. No code needed.">
        <FormDialog triggerVariant="primary" trigger={<><Plus className="size-5" aria-hidden />Add field</>} title="Add a field" intro="It is saved as a draft until you publish it." action={addField} submitLabel="Save draft">
          <Field name="label" label="Question" maxLength={120} hint="For example, preferred interpreter language" /><Choose name="type" label="Type of answer" options={TYPES} />
          <Area name="options" label="Options, one on each line" optional hint="Only for a list of options" maxLength={1000} /><Check name="required" label="Staff must answer it" />
        </FormDialog>
      </PageHeader>
      <Card flush title="Interaction form">
        <Table caption="Form fields" columns={["Question", { label: "Type", hide: "md" }, "Status", { label: "Action", hidden: true, end: true }]} empty={<Empty title="No extra fields yet">The standard questions are always there.</Empty>}
          rows={fields.map((f) => ({ key: f.id, cells: [
            <Two key="l" sub={f.options.join(", ") || (f.required ? "Must be answered" : "Optional")}>{f.label}</Two>, labelOf(TYPES, f.type), <Badge key="s" tone={f.status === "PUBLISHED" ? "green" : f.status === "DRAFT" ? "amber" : "neutral"}>{f.status === "PUBLISHED" ? "In use" : f.status === "DRAFT" ? "Draft" : "Retired"}</Badge>,
            <ActionForm key="a" action={setFieldStatus} small variant={f.status === "PUBLISHED" ? "ghost" : "secondary"} submitLabel={f.status === "PUBLISHED" ? "Retire" : "Publish"} className=""><input type="hidden" name="id" value={f.id} /><input type="hidden" name="status" value={f.status === "PUBLISHED" ? "RETIRED" : "PUBLISHED"} /></ActionForm>,
          ] }))} />
      </Card>
    </>
  );
}
