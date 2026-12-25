"use client";

import { Activity, BarChart3, BookOpen, Building2, CalendarCheck, CalendarDays, FileSignature, FolderOpen, FormInput, GraduationCap, Home, Inbox, LoaderCircle, Lock, Menu, MessagesSquare, Plug, Receipt, ScrollText, Send, Users, UserCog, X } from "lucide-react";
import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import type { NavItem } from "@/lib/nav";
import { Logo } from "./logo";

const icons: Record<string, typeof Home> = {
  "/home": Home, "/inbox": Inbox, "/tasks": CalendarCheck, "/people": Users, "/directory": BookOpen, "/cases": FolderOpen, "/referrals": Send,
  "/interactions": MessagesSquare, "/workload": Activity, "/reports": BarChart3, "/training": GraduationCap, "/agreements": FileSignature,
  "/invoices": Receipt, "/activities": CalendarDays, "/admin/users": UserCog, "/admin/forms": FormInput, "/admin/connections": Plug,
  "/admin/audit": ScrollText, "/admin/governance": Lock, "/super-admin": Building2, "/super-admin/logs": ScrollText,
};
type Groups = { group: string; items: NavItem[] }[];

function NavIcon({ href }: { href: string }) {
  const { pending } = useLinkStatus();
  const Icon = pending ? LoaderCircle : icons[href];
  return <Icon className={`size-5 shrink-0 ${pending ? "motion-safe:animate-spin" : ""}`} aria-hidden />;
}

function Nav({ groups }: { groups: Groups }) {
  const path = usePathname();
  const current = groups.flatMap((g) => g.items).map((i) => i.href).filter((h) => path === h || path.startsWith(`${h}/`)).sort((a, b) => b.length - a.length)[0];
  return (
    <nav aria-label="Main" className="flex-1 overflow-y-auto px-3 pb-6">
      {groups.map((g) => (
        <div key={g.group} className="mt-4">
          <h2 className="mb-1 px-3 text-sm font-semibold text-slate-400">{g.group}</h2>
          <ul className="space-y-0.5">
            {g.items.map((i) => (
              <li key={i.href}>
                <Link href={i.href} aria-current={current === i.href ? "page" : undefined}
                  className={`flex min-h-10 items-center gap-3 rounded-lg px-3 font-medium focus-visible:outline-white ${current === i.href ? "bg-teal text-white shadow-sm" : "text-slate-200 hover:bg-white/10 hover:text-white"}`}>
                  <NavIcon href={i.href} />{i.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export function Sidebar({ groups }: { groups: Groups }) {
  return (
    <aside className="no-print sticky top-0 hidden h-dvh w-62 shrink-0 flex-col bg-navy lg:flex">
      <div className="px-5 pt-5"><Logo light /></div>
      <Nav groups={groups} />
    </aside>
  );
}

export function MobileMenu({ groups }: { groups: Groups }) {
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
          <Nav groups={groups} />
        </div>
      </dialog>
    </div>
  );
}
