import { KeyRound, Pencil, Plus, UserPlus } from "lucide-react";
import type { Metadata } from "next";
import { ActionForm, Check, Choose, Field, FormDialog, FormGrid } from "@/components/form";
import { Avatar, Badge, Card, Empty, Notice, PageHeader, Table, Tabs, Two } from "@/components/ui";
import type { Role } from "@/generated/prisma/client";
import { formatDateTime } from "@/lib/dates";
import type { Option } from "@/lib/options";
import { ALL_PERMISSIONS, isPermission, PERMISSIONS } from "@/lib/permissions";
import { addEmployee, deleteRole, resetEmployeePassword, saveRole, setEmployeeStatus, updateEmployee } from "@/server/app/actions/admin";
import type { Search } from "@/server/app/queries";
import { can, requirePermission, type BusinessUser } from "@/server/auth/session";
import { withBusiness } from "@/server/db";

export const metadata: Metadata = { title: "Employees and roles" };

const AREAS: [string, string][] = [["inbox", "Inbox"], ["interaction", "Interactions"], ["person", "People"], ["case", "Cases"], ["note", "Notes"], ["assessment", "Risk"], ["referral", "Referrals"], ["task", "Tasks"], ["directory", "Directory"], ["workload", "Workload"], ["report", "Reports"], ["training", "Training"], ["agreement", "Agreements"], ["invoice", "Invoices"], ["activity", "Events"], ["user", "Employees"], ["role", "Roles"], ["form", "Forms"], ["connection", "Connections"], ["audit", "Activity log"], ["governance", "Governance"]];

function RoleFields({ user, role }: { user: BusinessUser; role?: Role }) {
  return (
    <>
      {role && <input type="hidden" name="id" value={role.id} />}
      <Field name="name" label="Role name" defaultValue={role?.name} maxLength={60} /><Field name="description" label="What this role does" optional defaultValue={role?.description} />
      <fieldset><legend className="mb-3 font-semibold">This role can</legend>
        <div className="space-y-4">{AREAS.map(([prefix, label]) => {
          const list = ALL_PERMISSIONS.filter((p) => p.startsWith(`${prefix}.`) && can(user, p));
          return list.length ? <div key={prefix}><p className="mb-1.5 text-sm font-semibold text-muted">{label}</p><div className="grid gap-2 sm:grid-cols-2">{list.map((p) => <Check key={p} name="permissions[]" value={p} label={PERMISSIONS[p]} defaultChecked={role?.permissions.includes(p)} />)}</div></div> : null;
        })}</div>
      </fieldset>
    </>
  );
}

export default async function UsersPage({ searchParams }: { searchParams: Search }) {
  const user = await requirePermission("user.manage");
  const showRoles = (await searchParams).tab === "roles" && can(user, "role.manage");
  return withBusiness(user.business.id, async (tx) => {
    const roles = await tx.role.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { users: true } } } });
    const people = await tx.user.findMany({ orderBy: [{ type: "asc" }, { name: "asc" }], select: { id: true, name: true, email: true, type: true, status: true, capacity: true, roleId: true, lastLoginAt: true, role: { select: { name: true, permissions: true } } } });
    const holds = (permissions: string[]) => permissions.every((p) => isPermission(p) && can(user, p));
    const assignable: Option[] = roles.filter((r) => holds(r.permissions)).map((r) => [r.id, r.name]);
    return (
      <>
        <PageHeader title="Employees and roles" intro="Who can sign in, and what each role is allowed to do.">
          {showRoles ? <FormDialog triggerVariant="primary" trigger={<><Plus className="size-5" aria-hidden />Add role</>} title="Add a role" action={saveRole} submitLabel="Create role"><RoleFields user={user} /></FormDialog>
            : <FormDialog triggerVariant="primary" trigger={<><UserPlus className="size-5" aria-hidden />Add employee</>} title="Add an employee" intro={user.business.isDemo ? "In the demo, the email is changed to a made-up address." : "No email is sent. Give them the password yourself."} action={addEmployee} submitLabel="Add employee"><FormGrid><Field name="name" label="Full name" maxLength={120} /><Field name="email" label="Email" type="email" autoComplete="off" /><Choose name="roleId" label="Role" options={assignable} placeholder="Choose a role" /><Field name="password" label="Temporary password" type="password" autoComplete="new-password" minLength={12} hint="At least 12 characters. They must change it." /></FormGrid></FormDialog>}
        </PageHeader>
        {can(user, "role.manage") && <Tabs label="Access" items={[{ href: "/admin/users", label: "Employees", active: !showRoles, count: people.length }, { href: "/admin/users?tab=roles", label: "Roles", active: showRoles, count: roles.length }]} />}
        {user.type !== "OWNER" && <Notice title="You can only give access you have yourself">Roles with other permissions, such as casework, are given by an owner.</Notice>}
        {showRoles ? (
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {roles.map((r) => {
              const own = people.find((p) => p.id === user.id)?.roleId === r.id;
              return (
                <li key={r.id} className="flex flex-col rounded-2xl border border-line bg-surface p-5 shadow-card">
                  <h2 className="text-lg font-bold">{r.name}</h2><p className="mt-1 flex-1 text-muted">{r.description}</p>
                  <p className="my-4 flex flex-wrap gap-2"><Badge tone="teal">{r.permissions.length} permissions</Badge><Badge>{r._count.users} employee{r._count.users === 1 ? "" : "s"}</Badge></p>
                  <div className="flex flex-wrap items-start gap-2 border-t border-line pt-4">
                    {own ? <span className="text-sm text-muted">This is your own role, so you cannot change it.</span> : holds(r.permissions) ? <><FormDialog small trigger={<><Pencil className="size-4" aria-hidden />Edit</>} title={`Edit ${r.name}`} action={saveRole} submitLabel="Save role"><RoleFields user={user} role={r} /></FormDialog>
                      {!r._count.users && <ActionForm action={deleteRole} small variant="ghost" submitLabel="Delete" className="space-y-2"><input type="hidden" name="id" value={r.id} /></ActionForm>}</> : <span className="text-sm text-muted">Managed by an owner</span>}
                  </div>
                </li>
              );
            })}
            {!roles.length && <li><Empty title="No roles yet" /></li>}
          </ul>
        ) : (
          <Card flush>
            <Table caption="Employees" columns={["Name", "Role", { label: "Status", hide: "md" }, { label: "Last sign-in", hide: "xl" }, { label: "Actions", hidden: true, end: true }]}
              rows={people.map((p) => {
                const editable = p.type === "EMPLOYEE" && p.id !== user.id;
                const full = holds(p.role?.permissions ?? []);
                const options = full ? assignable : p.roleId ? [[p.roleId, p.role!.name] as Option] : assignable;
                return { key: p.id, cells: [
                  <span key="n" className="flex items-center gap-3"><span className="hidden sm:block"><Avatar name={p.name} /></span><span className="min-w-0"><Two sub={<span className="break-all">{p.email}</span>}>{p.name}</Two></span></span>,
                  p.type === "OWNER" ? <Badge key="r" tone="teal">Owner</Badge> : (p.role?.name ?? "No role"), <Badge key="s" tone={p.status === "ACTIVE" ? "green" : "red"}>{p.status === "ACTIVE" ? "Active" : "Blocked"}</Badge>, p.lastLoginAt ? formatDateTime(p.lastLoginAt) : <span className="text-muted">Never</span>,
                  editable ? (
                    <span key="a" className="flex flex-wrap items-start justify-end gap-2">
                      <FormDialog small trigger={<><Pencil className="size-4" aria-hidden />Edit</>} title={`Edit ${p.name}`} action={updateEmployee} submitLabel="Save"><input type="hidden" name="id" value={p.id} /><Field name="name" label="Full name" defaultValue={p.name} maxLength={120} /><Choose name="roleId" label="Role" options={options} defaultValue={p.roleId ?? ""} placeholder="Choose a role" hint={full ? undefined : "Only an owner can change this role."} /><Field name="capacity" label="Most cases at once" type="number" min={0} max={200} defaultValue={p.capacity} /></FormDialog>
                      {full && !user.business.isDemo && <FormDialog small triggerVariant="ghost" trigger={<><KeyRound className="size-4" aria-hidden />Password</>} title={`New password for ${p.name}`} intro="This signs them out everywhere. Give them the new password yourself." action={resetEmployeePassword} submitLabel="Set password"><input type="hidden" name="id" value={p.id} /><Field name="password" label="Temporary password" type="password" autoComplete="new-password" minLength={12} hint="At least 12 characters. They must change it." /></FormDialog>}
                      <ActionForm action={setEmployeeStatus} small variant="ghost" submitLabel={p.status === "ACTIVE" ? "Block" : "Unblock"} className="space-y-2"><input type="hidden" name="id" value={p.id} /><input type="hidden" name="status" value={p.status === "ACTIVE" ? "BLOCKED" : "ACTIVE"} /></ActionForm>
                    </span>) : p.id === user.id ? <span key="y" className="text-sm text-muted">You</span> : "",
                ] };
              })} />
          </Card>
        )}
      </>
    );
  });
}
