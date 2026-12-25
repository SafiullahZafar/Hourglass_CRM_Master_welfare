import type { Permission } from "./permissions";

export type NavItem = { href: string; label: string; needs: Permission[] };
/** An empty "needs" means every signed-in member of the business. */
export const NAV: { group: string; items: NavItem[] }[] = [
  { group: "Today", items: [
    { href: "/home", label: "My day", needs: [] },
    { href: "/inbox", label: "Inbox", needs: ["inbox.view"] },
    { href: "/tasks", label: "Calendar and tasks", needs: ["task.view"] },
  ] },
  { group: "People", items: [
    { href: "/people", label: "People", needs: ["person.view"] },
    { href: "/directory", label: "Referral directory", needs: ["directory.view"] },
  ] },
  { group: "Casework", items: [
    { href: "/cases", label: "Cases", needs: ["case.view"] },
    { href: "/referrals", label: "Referrals", needs: ["referral.view"] },
    { href: "/interactions", label: "Interactions", needs: ["interaction.view"] },
    { href: "/workload", label: "Team workload", needs: ["workload.view"] },
  ] },
  { group: "Insights", items: [{ href: "/reports", label: "Reports", needs: ["report.casework", "report.training", "report.system"] }] },
  { group: "Operations", items: [
    { href: "/training", label: "Training", needs: ["training.manage"] },
    { href: "/agreements", label: "Agreements", needs: ["agreement.manage"] },
    { href: "/invoices", label: "Invoices", needs: ["invoice.manage"] },
    { href: "/activities", label: "Events and resources", needs: ["activity.manage"] },
  ] },
  { group: "Administration", items: [
    { href: "/admin/users", label: "Employees and roles", needs: ["user.manage"] },
    { href: "/admin/forms", label: "Form fields", needs: ["form.manage"] },
    { href: "/admin/connections", label: "Connections", needs: ["connection.manage"] },
    { href: "/admin/audit", label: "Activity log", needs: ["audit.view"] },
    { href: "/admin/governance", label: "Data governance", needs: ["governance.requests", "governance.settings"] },
  ] },
];
export const SUPER_NAV: typeof NAV = [
  { group: "Overview", items: [{ href: "/super-admin", label: "Dashboard", needs: [] }] },
  { group: "Manage", items: [
    { href: "/super-admin/businesses", label: "Businesses", needs: [] },
    { href: "/super-admin/accounts", label: "Accounts", needs: [] },
    { href: "/super-admin/demos", label: "Demos", needs: [] },
  ] },
  { group: "Monitor", items: [{ href: "/super-admin/logs", label: "Activity log", needs: [] }] },
];

export const visibleNav = (permissions: readonly string[]) =>
  NAV.map((g) => ({ ...g, items: g.items.filter((i) => !i.needs.length || i.needs.some((p) => permissions.includes(p))) })).filter((g) => g.items.length);
