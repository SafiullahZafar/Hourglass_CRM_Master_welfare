import type { LucideIcon } from "lucide-react";
import { AlertTriangle, ArrowDownRight, ArrowRight, ArrowUpRight, Ban, CheckCircle2, ChevronLeft, ChevronRight, Circle, CircleAlert, Clock, HelpCircle, Inbox, ShieldCheck } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Sparkline } from "./charts";
import { labelOf, PRIORITIES, RISKS, SAFETY, STAGES } from "@/lib/options";

type Variant = "primary" | "secondary" | "ghost" | "danger";
const variants: Record<Variant, string> = {
  primary: "bg-brand text-ink shadow-sm hover:bg-brand-dim font-semibold",
  secondary: "border border-line bg-surface text-ink hover:border-zinc-400 hover:bg-zinc-100",
  ghost: "text-ink hover:bg-brand-soft hover:text-ink",
  danger: "bg-red-600 text-white hover:bg-red-700",
};
export const button = (variant: Variant = "primary", small = false) =>
  `inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl font-semibold transition-all disabled:cursor-not-allowed disabled:opacity-50 ${small ? "min-h-9 px-3 text-sm" : "min-h-11 px-5"} ${variants[variant]}`;

export function LinkButton({ href, variant, small, children }: { href: string; variant?: Variant; small?: boolean; children: ReactNode }) {
  return <Link href={href} className={button(variant, small)}>{children}</Link>;
}

export function PageHeader({ title, intro, back, children }: { title: ReactNode; intro?: ReactNode; back?: [href: string, label: string]; children?: ReactNode }) {
  return (
    <header className="mb-8 flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        {back && (
          <Link href={back[0]} className="mb-2 inline-flex items-center gap-1.5 text-sm font-semibold text-ink hover:text-ink/70 transition-colors">
            <ChevronLeft className="size-4" aria-hidden /> {back[1]}
          </Link>
        )}
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
        {intro && <p className="mt-1.5 max-w-3xl text-muted">{intro}</p>}
      </div>
      {children && <div className="no-print flex flex-wrap gap-2 pt-1">{children}</div>}
    </header>
  );
}

export function Card({ title, note, action, children, flush = false, className = "" }: { title?: ReactNode; note?: ReactNode; action?: ReactNode; children: ReactNode; flush?: boolean; className?: string }) {
  return (
    <section className={`group min-w-0 overflow-hidden rounded-2xl border border-line bg-surface shadow-card transition-shadow hover:shadow-md ${className}`}>
      {title && (
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
          <div>
            <h2 className="font-bold text-ink">{title}</h2>
            {note && <p className="mt-0.5 text-sm text-muted">{note}</p>}
          </div>
          {action}
        </div>
      )}
      <div className={flush ? "" : "p-5"}>{children}</div>
    </section>
  );
}

const tones = {
  neutral: "bg-zinc-100 text-zinc-700",
  teal:    "bg-brand-soft text-ink",
  blue:    "bg-zinc-100 text-zinc-700",
  green:   "bg-brand-soft text-ink",
  amber:   "bg-zinc-200 text-zinc-800",
  red:     "bg-red-100 text-red-900",
};
export type Tone = keyof typeof tones;

export function Badge({ tone = "neutral", icon: Icon, children }: { tone?: Tone; icon?: LucideIcon; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-sm font-semibold ${tones[tone]}`}>
      {Icon && <Icon className="size-3.5 shrink-0" aria-hidden />}
      {children}
    </span>
  );
}

const pick = <T,>(map: Record<string, T>, key: string, fallback: T) => map[key] ?? fallback;

export function PriorityBadge({ value }: { value: string }) {
  const [tone, icon] = pick<[Tone, LucideIcon]>({ RED: ["red", CircleAlert], AMBER: ["amber", Clock] }, value, ["green", Circle]);
  return <Badge tone={tone} icon={icon}>{labelOf(PRIORITIES, value)}</Badge>;
}
export function RiskBadge({ value }: { value: string | null }) {
  if (!value) return <Badge icon={HelpCircle}>Not assessed</Badge>;
  const [tone, icon] = pick<[Tone, LucideIcon]>({ HIGH: ["red", AlertTriangle], MEDIUM: ["amber", CircleAlert] }, value, ["blue", ShieldCheck]);
  return <Badge tone={tone} icon={icon}>{labelOf(RISKS, value)} risk</Badge>;
}
export function StageBadge({ value }: { value: string }) {
  const tone = pick<Tone>({ ACTIVE: "teal", CLOSED: "neutral", REVIEW: "blue", READY: "blue", ASSESSMENT: "blue" }, value, "amber");
  return <Badge tone={tone}>{labelOf(STAGES, value)}</Badge>;
}
export function SafetyBadge({ value }: { value: string }) {
  const [tone, icon] = pick<[Tone, LucideIcon]>({ SAFE: ["green", CheckCircle2], RESTRICTED: ["amber", AlertTriangle], PROHIBITED: ["red", Ban] }, value, ["neutral", HelpCircle]);
  return <Badge tone={tone} icon={icon}>{labelOf(SAFETY, value)}</Badge>;
}

export type Change = { now: number; before: number; period: string };
function ChangeNote({ now, before, period }: Change) {
  const gap = now - before;
  const Icon = gap > 0 ? ArrowUpRight : ArrowDownRight;
  return <span className="mt-1.5 flex items-center gap-1 text-sm text-muted">{gap !== 0 && <Icon className="size-4 shrink-0" aria-hidden />}{gap === 0 ? `Same as ${period}` : `${Math.abs(gap)} ${gap > 0 ? "more" : "fewer"} than ${period}`}</span>;
}

/** A KPI card. "trend" adds a small line, and "change" compares with an earlier period. */
export function StatTile({ label, value, note, change, trend, icon: Icon, href, tone = "teal" }: { label: string; value: ReactNode; note?: string; change?: Change; trend?: number[]; icon: LucideIcon; href?: string; tone?: Tone }) {
  const isPrimary = tone === "teal" || tone === "green";
  const body = (
    <span className="flex flex-col h-full">
      {/* top row */}
      <span className="flex items-start justify-between gap-3">
        <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${isPrimary ? "bg-brand text-ink" : tones[tone]}`}>
          <Icon className="size-5" aria-hidden />
        </span>
        {trend && <Sparkline values={trend} />}
      </span>
      {/* value */}
      <span className="mt-4 block text-3xl font-bold leading-none tracking-tight sm:text-4xl">{value}</span>
      {/* label */}
      <span className="mt-2 block text-sm font-medium text-muted">{label}</span>
      {note && <span className="mt-1 block text-xs text-muted">{note}</span>}
      {change && <ChangeNote {...change} />}
    </span>
  );
  const base = "relative block overflow-hidden rounded-2xl border border-line bg-surface p-5 shadow-card";
  const accent = isPrimary ? "before:absolute before:inset-y-0 before:left-0 before:w-1 before:bg-brand" : "";
  return href
    ? <Link href={href} className={`${base} ${accent} transition-all hover:-translate-y-0.5 hover:border-brand/50 hover:shadow-md`}>{body}</Link>
    : <div className={`${base} ${accent}`}>{body}</div>;
}
export const StatGrid = ({ children }: { children: ReactNode }) => <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{children}</div>;

export function Empty({ title, children, icon: Icon = Inbox }: { title: string; children?: ReactNode; icon?: LucideIcon }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <span className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-brand-soft">
        <Icon className="size-7 text-ink" aria-hidden />
      </span>
      <p className="font-bold text-ink">{title}</p>
      {children && <div className="mt-1 max-w-md text-muted">{children}</div>}
    </div>
  );
}

type Column = string | { label: string; hide?: "md" | "lg" | "xl"; end?: boolean; hidden?: boolean };
const hideAt = { md: "hidden md:table-cell", lg: "hidden lg:table-cell", xl: "hidden xl:table-cell" };

/** Columns marked with "hide" appear only on wider screens, so tables stay readable on a phone. */
export function Table({ caption, columns, rows, empty }: { caption: string; columns: Column[]; rows: { key: string; cells: ReactNode[] }[]; empty?: ReactNode }) {
  if (!rows.length) return <>{empty ?? <Empty title="Nothing to show" />}</>;
  const cols = columns.map((c) => (typeof c === "string" ? { label: c } : c));
  const cls = (c: (typeof cols)[number]) => `${c.hide ? hideAt[c.hide] : ""} ${c.end ? "text-right" : "text-left"}`;
  return (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={caption}>
      <table className="w-full border-collapse">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-line bg-canvas">
            {cols.map((c) => (
              <th key={c.label} scope="col" className={`px-4 py-3 text-xs font-bold uppercase tracking-wide text-muted first:pl-5 last:pr-5 ${cls(c)}`}>
                {c.hidden ? <span className="sr-only">{c.label}</span> : c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key} className="border-b border-line last:border-0 hover:bg-brand-soft/40 transition-colors">
              {row.cells.map((cell, i) => <td key={cols[i].label} className={`px-4 py-3.5 align-middle first:pl-5 last:pr-5 ${cls(cols[i])}`}>{cell}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function TextLink({ href, children, sub }: { href: string; children: ReactNode; sub?: ReactNode }) {
  return (
    <span className="block min-w-0">
      <Link href={href} className="font-semibold text-ink underline underline-offset-4 decoration-brand hover:decoration-2 transition-all">{children}</Link>
      {sub && <span className="block text-sm text-muted">{sub}</span>}
    </span>
  );
}
export const Two = ({ children, sub }: { children: ReactNode; sub?: ReactNode }) => (
  <span className="block"><span className="font-semibold">{children}</span>{sub && <span className="block text-sm text-muted">{sub}</span>}</span>
);

export function Tabs({ label, items }: { label: string; items: { href: string; label: string; active: boolean; count?: number }[] }) {
  return (
    <nav aria-label={label} className="no-print mb-5 flex gap-1 overflow-x-auto border-b border-line">
      {items.map((t) => (
        <Link key={t.href} href={t.href} scroll={false} aria-current={t.active ? "page" : undefined}
          className={`-mb-px flex min-h-11 items-center gap-2 whitespace-nowrap border-b-2 px-4 font-semibold transition-colors ${t.active ? "border-ink text-ink" : "border-transparent text-muted hover:text-ink"}`}>
          {t.label}
          {t.count !== undefined && (
            <span className={`rounded-full px-2 text-xs font-bold ${t.active ? "bg-brand text-ink" : "bg-zinc-100 text-muted"}`}>{t.count}</span>
          )}
        </Link>
      ))}
    </nav>
  );
}

export function Details({ items }: { items: [label: string, value: ReactNode][] }) {
  return (
    <dl className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
      {items.map(([label, value]) => (
        <div key={label}>
          <dt className="text-xs font-bold uppercase tracking-wide text-muted">{label}</dt>
          <dd className="mt-1 break-words font-medium">{value || <span className="font-normal text-muted">Not recorded</span>}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Notice({ tone = "teal", icon: Icon = ShieldCheck, title, children }: { tone?: Tone; icon?: LucideIcon; title?: string; children?: ReactNode }) {
  return (
    <div className={`mb-5 flex gap-3 rounded-2xl px-4 py-3.5 ${tones[tone]}`}>
      <Icon className="mt-0.5 size-5 shrink-0" aria-hidden />
      <div>{title && <p className="font-bold">{title}</p>}{children && <div>{children}</div>}</div>
    </div>
  );
}

export function Avatar({ name, light = false }: { name: string; light?: boolean }) {
  const initials = name.split(" ").map((p) => p[0]).slice(0, 2).join("");
  return (
    <span aria-hidden className={`flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-bold ${light ? "bg-white/15 text-white" : "bg-brand text-ink"}`}>
      {initials}
    </span>
  );
}

export function Meter({ value, max, label }: { value: number; max: number; label: string }) {
  const full = value >= max;
  return (
    <span className="flex items-center gap-3">
      <svg className="h-2.5 w-24 shrink-0 sm:w-32" role="img" aria-label={label}>
        <rect width="100%" height="10" rx="5" className="fill-zinc-200" />
        <rect width={`${Math.min(100, (value / Math.max(1, max)) * 100)}%`} height="10" rx="5" className={full ? "fill-red-600" : "fill-brand"} />
      </svg>
      <span className="whitespace-nowrap text-sm font-semibold">{value} of {max}{full && <span className="text-red-700"> · full</span>}</span>
    </span>
  );
}

export type Datum = { label: string; value: number | null };

/** Bars for comparing named groups. Every value is also written as text. */
export function BarList({ data, max: top }: { data: Datum[]; max?: number }) {
  const max = top ?? Math.max(1, ...data.map((d) => d.value ?? 0));
  if (!data.length) return <Empty title="No records in this period" />;
  return (
    <ul className="space-y-3.5">
      {data.map((d) => (
        <li key={d.label}>
          <div className="mb-1 flex justify-between gap-4"><span>{d.label}</span><span className="font-semibold">{d.value === null ? <span className="font-normal text-muted">Group too small</span> : d.value}</span></div>
          <svg className="h-3 w-full" aria-hidden="true">
            <rect width="100%" height="12" rx="4" className="fill-zinc-100" />
            {d.value ? <rect width={`${(d.value / max) * 100}%`} height="12" rx="4" className="fill-brand" /> : null}
          </svg>
        </li>
      ))}
    </ul>
  );
}

/** Columns for change over time. Hover or focus shows the value, and a table is below. */
export function ColumnChart({ data, unit }: { data: Datum[]; unit: string }) {
  const max = Math.max(1, ...data.map((d) => d.value ?? 0));
  return (
    <div>
      <div className="flex h-52 items-end gap-1.5 border-b border-zinc-200 sm:gap-3">
        {data.map((d) => (
          <div key={d.label} tabIndex={0} aria-label={`${d.label}: ${d.value ?? "group too small"} ${unit}`} role="img" className="group relative flex h-full flex-1 justify-center">
            <span className="pointer-events-none absolute -top-2 z-10 hidden whitespace-nowrap rounded-xl bg-ink px-2.5 py-1 text-sm font-semibold text-white group-hover:block group-focus:block">{d.value ?? "Too small"} {d.value !== null && unit}</span>
            <svg className="h-full w-full max-w-6 overflow-hidden" aria-hidden="true">
              <rect y={`${100 - ((d.value ?? 0) / max) * 88}%`} width="100%" height="120%" rx="4" className="fill-brand group-hover:fill-brand-dim" />
            </svg>
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-1.5 text-center text-xs text-muted sm:gap-3 sm:text-sm">{data.map((d) => <span key={d.label} className="flex-1">{d.label}</span>)}</div>
      <details className="mt-4">
        <summary className="inline-block rounded font-semibold text-ink underline underline-offset-4 decoration-brand hover:decoration-2 transition-all">Show as a table</summary>
        <table className="mt-3 w-full max-w-sm text-left">
          <thead><tr><th className="py-1 text-sm text-muted">Week starting</th><th className="py-1 text-sm text-muted">{unit}</th></tr></thead>
          <tbody>{data.map((d) => <tr key={d.label} className="border-t border-line"><td className="py-1.5">{d.label}</td><td>{d.value ?? "Group too small"}</td></tr>)}</tbody>
        </table>
      </details>
    </div>
  );
}

export const PAGE_SIZE = 25;
export function Pages({ page, total, href }: { page: number; total: number; href: (page: number) => string }) {
  const last = Math.max(1, Math.ceil(total / PAGE_SIZE));
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3">
      <p className="text-sm text-muted">{total === 0 ? "No results" : `${(page - 1) * PAGE_SIZE + 1} to ${Math.min(total, page * PAGE_SIZE)} of ${total}`}</p>
      {last > 1 && (
        <nav aria-label="Pages" className="flex items-center gap-2">
          {page > 1 && <LinkButton href={href(page - 1)} variant="secondary" small><ChevronLeft className="size-4" aria-hidden />Previous</LinkButton>}
          {page < last && <LinkButton href={href(page + 1)} variant="secondary" small>Next<ChevronRight className="size-4" aria-hidden /></LinkButton>}
        </nav>
      )}
    </div>
  );
}

export function RowLink({ href, title, sub, end }: { href: string; title: ReactNode; sub?: ReactNode; end?: ReactNode }) {
  return (
    <Link href={href} className="group flex items-center justify-between gap-4 border-b border-line px-5 py-3.5 last:border-0 hover:bg-brand-soft/50 transition-colors">
      <span className="min-w-0">
        <span className="block font-semibold group-hover:text-ink">{title}</span>
        {sub && <span className="block text-sm text-muted">{sub}</span>}
      </span>
      <span className="flex shrink-0 items-center gap-2">{end}<ArrowRight className="size-4 text-ink opacity-40 group-hover:opacity-100 transition-opacity" aria-hidden /></span>
    </Link>
  );
}
