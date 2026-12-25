import { Ban, Building2, Pencil, Plus, UserPlus, Users } from "lucide-react";
import type { Metadata } from "next";
import { ActionForm, Field, FormDialog, FormGrid } from "@/components/form";
import { OpenButton } from "@/components/platform";
import { Badge, Card, Empty, PageHeader, StatGrid, StatTile, Table, Two } from "@/components/ui";
import { formatDate } from "@/lib/dates";
import { addOwner, createBusiness, renameBusiness, setBusinessStatus, setOwnerStatus } from "@/server/platform/actions";
import { requireSuperAdmin } from "@/server/auth/session";
import { withSystem } from "@/server/db";

export const metadata: Metadata = { title: "Businesses" };
const OwnerFields = () => <><Field name="ownerName" label="Owner's name" maxLength={120} /><Field name="email" label="Owner's email" type="email" autoComplete="off" /><Field name="password" label="Temporary password" type="password" autoComplete="new-password" minLength={12} hint="At least 12 characters. They must change it." /></>;
const Status = ({ id, status }: { id: string; status: string }) => <><input type="hidden" name="id" value={id} /><input type="hidden" name="status" value={status === "ACTIVE" ? "BLOCKED" : "ACTIVE"} /></>;

export default async function SuperAdminPage() {
  await requireSuperAdmin();
  const businesses = await withSystem((tx) => tx.business.findMany({ where: { kind: "REAL" }, orderBy: { name: "asc" }, select: { id: true, name: true, status: true, createdAt: true, _count: { select: { users: true } }, users: { where: { type: "OWNER" }, orderBy: { name: "asc" }, select: { id: true, name: true, email: true, status: true } } } }));
  return (
    <>
      <PageHeader title="Businesses" intro="Each business sees only its own data. Open one to see every page as its owner or any role. Opening is view only and is logged.">
        <FormDialog triggerVariant="primary" trigger={<><Plus className="size-5" aria-hidden />Add business</>} title="Add a business" intro="It starts with seven roles, which the owner can change." action={createBusiness} submitLabel="Create business"><FormGrid><Field name="name" label="Business name" wide maxLength={120} /><OwnerFields /></FormGrid></FormDialog>
      </PageHeader>
      <StatGrid>
        <StatTile icon={Building2} label="Active businesses" value={businesses.filter((b) => b.status === "ACTIVE").length} /><StatTile icon={Ban} label="Blocked" value={businesses.filter((b) => b.status !== "ACTIVE").length} tone="red" />
        <StatTile icon={Users} label="Accounts" value={businesses.reduce((n, b) => n + b._count.users, 0)} tone="blue" /><StatTile icon={UserPlus} label="Owners" value={businesses.reduce((n, b) => n + b.users.length, 0)} tone="amber" />
      </StatGrid>
      <Card flush>
        <Table caption="Businesses" columns={["Name", "Status", { label: "Owners", hide: "lg" }, { label: "Accounts", hide: "md" }, { label: "Actions", hidden: true, end: true }]} empty={<Empty title="No businesses yet" icon={Building2} />}
          rows={businesses.map((b) => ({ key: b.id, cells: [
            <span key="n" className="font-semibold">{b.name}</span>, <Badge key="s" tone={b.status === "ACTIVE" ? "green" : "red"}>{b.status === "ACTIVE" ? "Active" : "Blocked"}</Badge>,
            <ul key="o" className="space-y-1.5">{b.users.map((o) => <li key={o.id} className="flex items-center gap-3"><Two sub={o.email}>{o.name}</Two>{o.status !== "ACTIVE" && <Badge tone="red">Blocked</Badge>}<ActionForm action={setOwnerStatus} small variant="ghost" className="" submitLabel={o.status === "ACTIVE" ? "Block" : "Unblock"}><Status id={o.id} status={o.status} /></ActionForm></li>)}</ul>,
            <Two key="u" sub={`Since ${formatDate(b.createdAt)}`}>{b._count.users}</Two>,
            <span key="a" className="flex flex-wrap justify-end gap-2">
              <OpenButton id={b.id} name={b.name} />
              <FormDialog small trigger={<><Pencil className="size-4" aria-hidden />Edit</>} title={`Edit ${b.name}`} action={renameBusiness} submitLabel="Save"><input type="hidden" name="id" value={b.id} /><Field name="name" label="Business name" defaultValue={b.name} maxLength={120} /></FormDialog>
              <FormDialog small trigger={<><UserPlus className="size-4" aria-hidden />Add owner</>} title={`Add an owner to ${b.name}`} action={addOwner} submitLabel="Add owner"><input type="hidden" name="id" value={b.id} /><OwnerFields /></FormDialog>
              <ActionForm action={setBusinessStatus} small variant="ghost" className="" submitLabel={b.status === "ACTIVE" ? "Block" : "Unblock"}><Status id={b.id} status={b.status} /></ActionForm>
            </span>,
          ] }))} />
      </Card>
    </>
  );
}
