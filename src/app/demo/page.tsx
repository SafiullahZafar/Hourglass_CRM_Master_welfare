import { ArrowRight, BarChart3, Briefcase, ClipboardCheck, Clock, Headset, Receipt, Settings, ShieldCheck, Trash2, UserLock, WifiOff } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/form";
import { Logo } from "@/components/logo";
import { formatDateTime } from "@/lib/dates";
import { ROLE_TEMPLATES } from "@/lib/permissions";
import { getCurrentUser, readDemoCookie } from "@/server/auth/session";
import { getDemo } from "@/server/demo";
import { enterDemoAction } from "@/server/demo-actions";

export const metadata: Metadata = { title: "Try the demo" };

const icons: Record<string, typeof Headset> = { HELPLINE: Headset, FRONTLINE: ClipboardCheck, SPECIALIST: UserLock, LEAD: ShieldCheck, REPORTING: BarChart3, TRAINING: Receipt, ADMIN: Settings, OWNER: Briefcase };
const roles = [
  { code: "OWNER", name: "Owner", description: "Sees everything in the business and manages employees and roles", person: "Olivia Hartnell" },
  ...ROLE_TEMPLATES,
];

export default async function DemoPage() {
  const [demo, user] = await Promise.all([getDemo(await readDemoCookie()), getCurrentUser()]);
  return (
    <div className="min-h-dvh">
      <header className="bg-navy pb-28 text-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5 sm:px-8">
          <Logo light />
          <Link href="/login" className="rounded-lg border border-white/40 px-4 py-2 font-semibold hover:bg-white/10 focus-visible:outline-white">Sign in</Link>
        </div>
        <div className="mx-auto max-w-6xl px-5 pt-8 sm:px-8">
          <h1 className="text-4xl font-bold tracking-tight">Choose who you want to be</h1>
          <p className="mt-3 max-w-2xl text-lg text-slate-300">
            {demo ? `Your workspace ${demo.name} is ready and stays the same in this browser until ${formatDateTime(demo.expiresAt)}.` : "Pick a role and we will build a private workspace for you, with 120 made-up people and 64 cases."}
            {" "}You can change role at any time.
          </p>
          {user && !user.business?.isDemo && <p className="mt-3 text-amber-200">You are signed in as {user.name}. Opening the demo signs you out of that account.</p>}
        </div>
      </header>
      <main className="mx-auto -mt-20 max-w-6xl px-5 pb-16 sm:px-8">
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {roles.map((r) => {
            const Icon = icons[r.code];
            return (
              <li key={r.code} className="flex flex-col rounded-2xl border border-line bg-white p-5 shadow-card">
                <span className="mb-4 flex size-12 items-center justify-center rounded-xl bg-teal-soft text-teal"><Icon className="size-6" aria-hidden /></span>
                <h2 className="text-lg font-bold leading-snug">{r.name}</h2>
                <p className="mb-5 mt-1 flex-1 text-muted">{r.description}</p>
                <ActionForm action={enterDemoAction} variant={r.code === "OWNER" ? "primary" : "secondary"} full className="space-y-3" submitLabel={<>Open as {r.person.split(" ")[0]}<ArrowRight className="size-4" aria-hidden /></>}>
                  <input type="hidden" name="role" value={r.code} />
                </ActionForm>
              </li>
            );
          })}
        </ul>
        <ul className="mt-10 grid gap-5 text-muted sm:grid-cols-3">
          <li className="flex gap-3"><Trash2 className="mt-0.5 size-5 shrink-0 text-teal" aria-hidden />Deleted after 24 hours, with everything in it.</li>
          <li className="flex gap-3"><Clock className="mt-0.5 size-5 shrink-0 text-teal" aria-hidden />Refresh or come back later in this browser and your changes are still there.</li>
          <li className="flex gap-3"><WifiOff className="mt-0.5 size-5 shrink-0 text-teal" aria-hidden />Nothing is emailed, called or charged. Please do not enter real people.</li>
        </ul>
      </main>
    </div>
  );
}
