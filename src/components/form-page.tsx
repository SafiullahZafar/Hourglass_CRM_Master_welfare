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
      <aside className="relative hidden overflow-hidden bg-navy p-12 text-white lg:flex lg:flex-col xl:p-16">
        <LogoMark bare className="pointer-events-none absolute -bottom-32 -right-44 size-[36rem] opacity-[0.07]" />
        <Logo light />
        <div className="relative my-auto max-w-lg py-12">
          <p className="text-4xl font-bold leading-tight tracking-tight xl:text-5xl">Safer ageing starts with being heard.</p>
          <ul className="mt-10 space-y-6">
            {points.map(([Icon, heading, text]) => (
              <li key={heading} className="flex gap-4">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-white/10"><Icon className="size-5 text-teal-200" aria-hidden /></span>
                <span><span className="block font-bold">{heading}</span><span className="text-slate-300">{text}</span></span>
              </li>
            ))}
          </ul>
        </div>
      </aside>
      <main className="flex flex-col justify-center px-5 py-10 sm:px-10">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-10 lg:hidden"><Logo /></div>
          <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
          <p className="mb-8 mt-2 text-muted">{intro}</p>
          {children}
          {footer}
        </div>
      </main>
    </div>
  );
}
