import { ArrowLeft, ChevronDown, Eye, FlaskConical, KeyRound, LogOut, PhoneIncoming } from "lucide-react";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { formatDateTime } from "@/lib/dates";
import { SUPER_NAV, visibleNav } from "@/lib/nav";
import { logoutAction } from "@/server/auth/actions";
import type { CurrentUser } from "@/server/auth/service";
import { closeBusiness } from "@/server/platform/actions";
import { Toaster } from "./form";
import { RoleSwitcher } from "./role-switcher";
import { SearchBox } from "./search-box";
import { MobileMenu, Sidebar, type MenuProps } from "./sidebar";
import { Avatar, button } from "./ui";
import { ViewSwitcher } from "./view-switcher";

export function AppShell({ user, counts, children }: { user: CurrentUser; counts?: MenuProps["counts"]; children: ReactNode }) {
  const groups = user.type === "SUPER_ADMIN" ? SUPER_NAV : visibleNav(user.permissions);
  const viewing = user.type === "SUPER_ADMIN" ? null : user.viewing;
  const demo = user.business?.isDemo && !viewing;
  const menu = { groups, counts, user: { name: user.name, role: user.roleName, place: user.business?.name ?? "All businesses" } };
  const canSearch = user.permissions.includes("person.view") || user.permissions.includes("case.view");
  return (
    <div className="flex min-h-dvh bg-canvas">
      <a href="#main" className="sr-only z-50 rounded-xl bg-surface p-3 font-semibold focus:not-sr-only focus:fixed focus:left-3 focus:top-3">Skip to main content</a>
      <Sidebar {...menu} />
      <div className="flex min-w-0 flex-1 flex-col">
        {viewing && (
          <div className="no-print flex flex-wrap items-center justify-between gap-x-6 gap-y-2 bg-brand px-4 py-2.5 text-ink sm:px-6">
            <p className="flex items-center gap-2 text-sm font-medium">
              <Eye className="size-4 shrink-0" aria-hidden />
              <span><strong>{viewing.business.name}</strong> · View only{viewing.type === "EMPLOYEE" && (viewing.person.hasRole ? ` · What ${viewing.person.name} sees` : " · Nobody has this role yet")}</span>
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <ViewSwitcher businessId={viewing.business.id} current={viewing.roleId ?? ""} roles={viewing.roles} />
              <form action={closeBusiness}>
                <button type="submit" className="flex items-center gap-1.5 rounded-xl border border-ink/25 px-3 py-1.5 text-sm font-semibold hover:bg-ink/10 transition-all">
                  <ArrowLeft className="size-4" aria-hidden />All businesses
                </button>
              </form>
            </div>
          </div>
        )}
        {demo && (
          <div className="no-print flex flex-wrap items-center justify-between gap-x-6 gap-y-2 bg-brand px-4 py-2.5 text-ink sm:px-6">
            <p className="flex items-center gap-2 text-sm font-medium">
              <FlaskConical className="size-4 shrink-0" aria-hidden />
              <span><strong>{user.business!.name}</strong> · Fictional data only · Deleted {formatDateTime(user.business!.expiresAt)}</span>
            </p>
            <RoleSwitcher current={user.type === "OWNER" ? "OWNER" : user.roleCode ?? ""} />
          </div>
        )}
        <header className="no-print sticky top-0 z-20 flex min-h-16 items-center gap-3 border-b border-line bg-surface/95 px-4 backdrop-blur-md sm:px-6">
          <MobileMenu {...menu} />
          {canSearch ? <SearchBox /> : <p className="truncate font-bold text-ink">{user.business?.name ?? "Platform administration"}</p>}
          <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-3">
            {user.permissions.includes("interaction.create") && (
              <Link href="/interactions/new" className={button()}>
                <PhoneIncoming className="size-5" aria-hidden />
                <span className="sr-only md:not-sr-only">Log interaction</span>
              </Link>
            )}
            <details className="group relative">
              <summary aria-label="Your account" className="flex items-center gap-2 rounded-xl p-1.5 hover:bg-zinc-100 transition-colors">
                <Avatar name={user.name} />
                <span className="hidden text-left leading-tight xl:block">
                  <span className="block font-bold">{user.name}</span>
                  <span className="block text-sm text-muted">{user.roleName}</span>
                </span>
                <ChevronDown className="hidden size-4 text-muted transition-transform group-open:rotate-180 sm:block" aria-hidden />
              </summary>
              <div className="absolute right-0 top-full z-30 mt-2 w-64 rounded-2xl border border-line bg-surface p-2 shadow-pop">
                <p className="border-b border-line px-3 pb-3 pt-2">
                  <span className="block font-bold">{user.name}</span>
                  <span className="block text-sm text-muted">{user.roleName}{user.business && `, ${user.business.name}`}</span>
                </p>
                {!demo && (
                  <Link href="/change-password" className="mt-1 flex min-h-11 items-center gap-3 rounded-xl px-3 hover:bg-brand-soft transition-colors">
                    <KeyRound className="size-4" aria-hidden />Change password
                  </Link>
                )}
                <form action={logoutAction}>
                  <button type="submit" className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 hover:bg-brand-soft transition-colors">
                    <LogOut className="size-4" aria-hidden />{demo ? "Leave demo" : "Sign out"}
                  </button>
                </form>
              </div>
            </details>
          </div>
        </header>
        <main id="main" className="mx-auto w-full max-w-[90rem] flex-1 px-4 py-6 sm:px-6 lg:py-8">{children}</main>
      </div>
      <Suspense><Toaster /></Suspense>
    </div>
  );
}
