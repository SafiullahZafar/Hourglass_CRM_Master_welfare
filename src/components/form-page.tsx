import { FileLock2, HeartHandshake, UsersRound } from "lucide-react";
import type { ReactNode } from "react";
import { Logo, LogoMark } from "./logo";

const points = [
  [HeartHandshake, "One clear record", "Every call, note and decision about a person in one place."],
  [UsersRound, "The right view for each role", "Staff see only the people and cases they work with."],
  [FileLock2, "Private by design", "Contact safety is shown first, and every change is logged."],
] as const;

export function FormPage({ title, intro, children, footer }: { title: string; intro: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-ink p-12 text-white lg:flex lg:flex-col xl:p-16">
        {/* Faint brand-mark watermark */}
        <LogoMark bare className="pointer-events-none absolute -bottom-32 -right-44 size-[36rem] opacity-[0.04]" />
        {/* Accent glow blob */}
        <div className="pointer-events-none absolute -top-40 -left-40 size-[32rem] rounded-full bg-brand opacity-[0.08] blur-3xl" />
        <Logo light />
        <div className="relative my-auto max-w-lg py-12">
          <p className="text-4xl font-bold leading-tight tracking-tight xl:text-5xl">
            Safer ageing starts with being heard.
          </p>
          <ul className="mt-10 space-y-6">
            {points.map(([Icon, heading, text]) => (
              <li key={heading} className="flex gap-4">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand/15 ring-1 ring-brand/30">
                  <Icon className="size-5 text-brand" aria-hidden />
                </span>
                <span>
                  <span className="block font-bold text-white">{heading}</span>
                  <span className="text-zinc-400">{text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        {/* Bottom decorative line */}
        <div className="h-px w-full bg-gradient-to-r from-transparent via-brand/30 to-transparent" />
      </aside>
      <main className="flex flex-col justify-center bg-canvas px-5 py-10 sm:px-10">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-10 lg:hidden"><Logo /></div>
          <h1 className="text-3xl font-bold tracking-tight text-ink">{title}</h1>
          <p className="mb-8 mt-2 text-muted">{intro}</p>
          {children}
          {footer}
        </div>
      </main>
    </div>
  );
}
