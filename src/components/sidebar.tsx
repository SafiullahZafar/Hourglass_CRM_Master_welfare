"use client";

import { Activity, BarChart3, BookOpen, Building2, CalendarCheck, CalendarDays, FileSignature, FlaskConical, FolderOpen, FormInput, GraduationCap, Home, Inbox, LayoutDashboard, LoaderCircle, Lock, Menu, MessagesSquare, Plug, Receipt, ScrollText, Send, Users, UserCog, X } from "lucide-react";
import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import type { NavItem } from "@/lib/nav";
import { Logo } from "./logo";
import { Avatar } from "./ui";

const icons: Record<string, typeof Home> = {
  "/home": Home, "/inbox": Inbox, "/tasks": CalendarCheck, "/people": Users, "/directory": BookOpen, "/cases": FolderOpen, "/referrals": Send,
  "/interactions": MessagesSquare, "/workload": Activity, "/reports": BarChart3, "/training": GraduationCap, "/agreements": FileSignature,
  "/invoices": Receipt, "/activities": CalendarDays, "/admin/users": UserCog, "/admin/forms": FormInput, "/admin/connections": Plug,
  "/admin/audit": ScrollText, "/admin/governance": Lock, "/super-admin": LayoutDashboard, "/super-admin/businesses": Building2, "/super-admin/accounts": Users, "/super-admin/demos": FlaskConical, "/super-admin/logs": ScrollText,
};
type Groups = { group: string; items: NavItem[] }[];
export type MenuProps = { groups: Groups; counts?: Record<string, { count: number; what: string }>; user: { name: string; role: string; place: string } };

function NavIcon({ href }: { href: string }) {
  const { pending } = useLinkStatus();
  const Icon = pending ? LoaderCircle : icons[href];
  return <Icon className={`size-5 shrink-0 ${pending ? "motion-safe:animate-spin" : ""}`} aria-hidden />;
}

function Nav({ groups, counts = {}, user }: MenuProps) {
  const path = usePathname();
  const current = groups.flatMap((g) => g.items).map((i) => i.href).filter((h) => path === h || path.startsWith(`${h}/`)).sort((a, b) => b.length - a.length)[0];
  return (
    <>
    <nav aria-label="Main" className="mt-3 flex-1 overflow-y-auto border-t border-white/10 px-3 pb-6 [scrollbar-color:var(--color-navy-light)_transparent] [scrollbar-width:thin]">
      {groups.map((g) => (
        <div key={g.group} className="mt-4">
          <h2 className="mb-1 px-3 text-sm font-semibold text-slate-400">{g.group}</h2>
          <ul className="space-y-0.5">
            {g.items.map((i) => (
              <li key={i.href}>
                <Link href={i.href} aria-current={current === i.href ? "page" : undefined}
                  className={`flex min-h-10 items-center gap-3 rounded-lg px-3 font-medium transition-colors focus-visible:outline-white ${current === i.href ? "bg-teal text-white shadow-sm" : "text-slate-200 hover:bg-white/10 hover:text-white"}`}>
                  <NavIcon href={i.href} />{i.label}{counts[i.href]?.count > 0 && <span className="ml-auto rounded-full bg-white/15 px-2 text-sm font-semibold text-white">{counts[i.href].count}<span className="sr-only"> {counts[i.href].what}</span></span>}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
    <div className="flex items-center gap-3 border-t border-white/10 px-5 py-4 text-white">
      <Avatar name={user.name} light />
      <p className="min-w-0 leading-tight"><span className="block truncate font-semibold">{user.name}</span><span className="block truncate text-sm text-slate-300">{user.role}</span><span className="block truncate text-sm text-slate-400">{user.place}</span></p>
    </div>
    </>
  );
}

export function Sidebar(menu: MenuProps) {
  return (
    <aside className="no-print sticky top-0 hidden h-dvh w-68 shrink-0 flex-col bg-navy lg:flex">
      <div className="px-5 pt-5"><Logo light /></div>
      <Nav {...menu} />
    </aside>
  );
}

export function MobileMenu(menu: MenuProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const path = usePathname();
  useEffect(() => dialog.current?.close(), [path]);
  return (
    <div className="lg:hidden">
      <button type="button" aria-label="Open menu" onClick={() => dialog.current?.showModal()} className="-ml-2 rounded-lg p-2.5 hover:bg-slate-100"><Menu className="size-6" aria-hidden /></button>
      <dialog ref={dialog} aria-label="Menu" className="m-0 h-dvh max-h-none w-72 max-w-[85vw] bg-navy p-0 text-white">
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-between px-5 pt-5"><Logo light />
            <button type="button" aria-label="Close menu" onClick={() => dialog.current?.close()} className="rounded-lg p-2 hover:bg-white/10"><X className="size-5" aria-hidden /></button>
          </div>
          <Nav {...menu} />
        </div>
      </dialog>
    </div>
  );
}
