import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/form";
import { ContactFields, IdentityFields } from "@/components/person-fields";
import { Card, Notice, PageHeader } from "@/components/ui";
import { addPerson } from "@/server/app/actions/people";
import { can, requirePermission } from "@/server/auth/session";

export const metadata: Metadata = { title: "Add person" };

export default async function NewPersonPage() {
  const user = await requirePermission("person.edit");
  if (!can(user, "case.view_all")) notFound();
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Add person" back={["/people", "People"]} intro="Only a name is required. Leave anything you do not know empty." />
      <Notice>Search for the name first at the top of the page. The person may already have a record.</Notice>
      <ActionForm action={addPerson} submitLabel="Add person" className="space-y-6">
        <Card title="About the person"><IdentityFields /></Card>
        <Card title="Contact safety" note="Shown first whenever someone opens this record"><ContactFields /></Card>
      </ActionForm>
    </div>
  );
}
