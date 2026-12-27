import { ArrowRight, BarChart3, Briefcase, ClipboardCheck, Clock, Headset, Receipt, Settings, ShieldCheck, Trash2, UserLock, WifiOff } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/form";
import { Logo, LogoMark } from "@/components/logo";
import { formatDateTime } from "@/lib/dates";
import { ROLE_TEMPLATES } from "@/lib/permissions";
import { getCurrentUser, readDemoCookie } from "@/server/auth/session";
import { getDemo } from "@/server/demo";
import { enterDemoAction } from "@/server/demo-actions";

export const metadata: Metadata = { title: "Try the demo" };

const icons: Record<string, typeof Headset> = {
  HELPLINE: Headset,
  FRONTLINE: ClipboardCheck,
  SPECIALIST: UserLock,
  LEAD: ShieldCheck,
  REPORTING: BarChart3,
  TRAINING: Receipt,
  ADMIN: Settings,
  OWNER: Briefcase,
};

const roles = [
  { code: "OWNER", name: "Owner", description: "Sees everything in the business and manages employees and roles", person: "Olivia Hartnell" },
  ...ROLE_TEMPLATES,
];

const facts = [
  { icon: Trash2, text: "Deleted after 24 hours, with everything in it." },
  { icon: Clock, text: "Come back later in this browser and your changes are still here." },
  { icon: WifiOff, text: "Nothing is emailed or charged. Please do not enter real people." },
];

export default async function DemoPage() {
  const [demo, user] = await Promise.all([getDemo(await readDemoCookie()), getCurrentUser()]);

  return (
    <div className="min-h-dvh bg-canvas">

      {/* ── Nav bar ─────────────────────────────────────────────── */}
      <nav className="sticky top-0 z-30 border-b border-white/10 bg-ink/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4 sm:px-8">
          <Logo light />
          <Link
            href="/login"
            className="rounded-xl border border-white/25 px-4 py-2 text-sm font-semibold text-white transition-all hover:border-brand hover:text-brand focus-visible:outline-brand"
          >
            Sign in
          </Link>
        </div>
      </nav>

      {/* ── Hero ────────────────────────────────────────────────── */}
      <section className="relative overflow-hidden bg-ink py-20 text-white sm:py-28">
        {/* Background decorations */}
        <div className="pointer-events-none absolute -top-48 -left-48 size-[36rem] rounded-full bg-brand opacity-[0.06] blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 -right-32 size-[28rem] rounded-full bg-brand opacity-[0.04] blur-2xl" />
        <LogoMark bare className="pointer-events-none absolute -bottom-20 right-10 size-[22rem] opacity-[0.035]" />

        <div className="relative mx-auto max-w-6xl px-5 sm:px-8">
          {/* Pill label */}
          <span className="mb-6 inline-flex items-center gap-2 rounded-full border border-brand/30 bg-brand/10 px-3.5 py-1 text-sm font-semibold text-brand">
            Live interactive demo
          </span>

          <h1 className="max-w-2xl text-4xl font-bold leading-tight tracking-tight sm:text-5xl lg:text-6xl">
            Choose who<br />you want to be
          </h1>

          <p className="mt-5 max-w-xl text-lg text-zinc-400 sm:text-xl">
            {demo
              ? `Your workspace "${demo.name}" is ready. It stays the same in this browser until ${formatDateTime(demo.expiresAt)}.`
              : "Pick a role and we'll build a private workspace with 120 made-up people and 64 cases. No account needed."}
            {" "}You can switch role at any time.
          </p>

          {user && !user.business?.isDemo && (
            <p className="mt-4 inline-flex items-center gap-2 rounded-xl bg-zinc-200/50 px-4 py-2.5 text-sm font-medium text-ink ring-1 ring-zinc-300">
              You&apos;re signed in as <strong>{user.name}</strong>. Opening the demo will sign you out of that account.
            </p>
          )}
        </div>
      </section>

      {/* ── Role cards ──────────────────────────────────────────── */}
      <section className="mx-auto max-w-6xl px-5 py-14 sm:px-8">
        <div className="mb-8">
          <h2 className="text-2xl font-bold text-ink">Pick a role to explore</h2>
          <p className="mt-1 text-muted">Each role has different permissions. The data is the same across all of them.</p>
        </div>

        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {roles.map((r) => {
            const Icon = icons[r.code];
            const isOwner = r.code === "OWNER";
            return (
              <li
                key={r.code}
                className={`group relative flex flex-col overflow-hidden rounded-2xl border bg-surface shadow-card transition-all hover:-translate-y-0.5 hover:shadow-md ${isOwner ? "border-brand/40 ring-1 ring-brand/20" : "border-line"}`}
              >
                {isOwner && (
                  <div className="absolute right-4 top-4">
                    <span className="rounded-full bg-brand px-2.5 py-0.5 text-xs font-bold text-ink">Full access</span>
                  </div>
                )}

                {/* Top colour strip */}
                <div className={`h-1.5 w-full ${isOwner ? "bg-brand" : "bg-zinc-100"}`} />

                <div className="flex flex-1 flex-col p-5">
                  {/* Icon */}
                  <span className={`mb-4 flex size-11 items-center justify-center rounded-xl ${isOwner ? "bg-brand text-ink" : "bg-zinc-100 text-zinc-600 group-hover:bg-brand-soft group-hover:text-ink"} transition-colors`}>
                    <Icon className="size-5" aria-hidden />
                  </span>

                  {/* Name + person */}
                  <h3 className="text-base font-bold leading-snug text-ink">{r.name}</h3>
                  <p className="mt-0.5 text-xs font-medium text-muted">{r.person}</p>

                  {/* Description */}
                  <p className="mb-5 mt-3 flex-1 text-sm text-muted">{r.description}</p>

                  {/* CTA */}
                  <ActionForm
                    action={enterDemoAction}
                    variant={isOwner ? "primary" : "secondary"}
                    full
                    className="space-y-0"
                    submitLabel={
                      <>
                        Open as {r.person.split(" ")[0]}
                        <ArrowRight className="size-4" aria-hidden />
                      </>
                    }
                  >
                    <input type="hidden" name="role" value={r.code} />
                  </ActionForm>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {/* ── Footer info strip ───────────────────────────────────── */}
      <footer className="border-t border-line bg-surface">
        <div className="mx-auto max-w-6xl px-5 py-10 sm:px-8">
          <ul className="grid gap-6 sm:grid-cols-3">
            {facts.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-start gap-3.5">
                <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-soft">
                  <Icon className="size-4 text-ink" aria-hidden />
                </span>
                <span className="text-sm text-muted">{text}</span>
              </li>
            ))}
          </ul>
          <p className="mt-8 text-xs text-zinc-400">
            &copy; Hourglass Safeguarding CRM &nbsp;·&nbsp;{" "}
            <Link href="/login" className="underline underline-offset-4 decoration-brand hover:text-ink transition-colors">
              Sign in to your account
            </Link>
          </p>
        </div>
      </footer>

    </div>
  );
}
