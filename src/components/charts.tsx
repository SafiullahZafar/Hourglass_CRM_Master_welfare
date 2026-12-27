import type { ReactNode } from "react";
import { Empty } from "./ui";

/** Chart colours, checked for colour blindness. Risk levels have their own fixed colours. */
export type ChartTone = "one" | "two" | "three" | "high" | "medium" | "standard" | "none";
const paint: Record<ChartTone, { stroke: string; fill: string; dot: string }> = {
  one: { stroke: "stroke-chart-1", fill: "fill-chart-1", dot: "bg-chart-1" },
  two: { stroke: "stroke-chart-2", fill: "fill-chart-2", dot: "bg-chart-2" },
  three: { stroke: "stroke-chart-3", fill: "fill-chart-3", dot: "bg-chart-3" },
  high: { stroke: "stroke-risk-high", fill: "fill-risk-high", dot: "bg-risk-high" },
  medium: { stroke: "stroke-risk-medium", fill: "fill-risk-medium", dot: "bg-risk-medium" },
  standard: { stroke: "stroke-chart-3", fill: "fill-chart-3", dot: "bg-chart-3" },
  none: { stroke: "stroke-zinc-400", fill: "fill-zinc-400", dot: "bg-zinc-400" },
};

const round = (n: number) => Math.round(n * 100) / 100;
/** Four even steps ending on a round number. */
function scale(max: number) {
  const raw = Math.max(1, max / 4);
  const size = 10 ** Math.floor(Math.log10(raw));
  const step = Math.ceil([1, 2, 5, 10].find((m) => m * size >= raw)! * size);
  return [0, 1, 2, 3, 4].map((i) => i * step);
}

export type Series = { name: string; tone: ChartTone; values: number[] };

/** Lines over time. Pointing at or focusing a date shows its values, and the same numbers are in the table below. */
export function TrendChart({ labels, series, heading }: { labels: string[]; series: Series[]; heading: string }) {
  const ticks = scale(Math.max(...series.flatMap((s) => s.values), 0));
  const top = ticks[4];
  const x = (i: number) => round(((i + 0.5) / labels.length) * 100);
  const y = (v: number) => round(100 - (v / top) * 100);
  const every = labels.length > 8 ? 2 : 1;
  return (
    <div>
      {series.length > 1 && (
        <ul className="mb-4 flex flex-wrap gap-x-5 gap-y-1">{series.map((s) => <li key={s.name} className="flex items-center gap-2 text-sm font-semibold"><span className={`h-1 w-4 rounded-full ${paint[s.tone].dot}`} />{s.name}</li>)}</ul>
      )}
      <div className="flex gap-3 pt-2">
        <div aria-hidden className="flex h-56 flex-col-reverse justify-between text-right text-xs leading-none text-muted tabular-nums">{ticks.map((t) => <span key={t} className="-my-1.5">{t.toLocaleString("en-GB")}</span>)}</div>
        <div className="min-w-0 flex-1">
          <div className="relative h-56">
            <svg className="absolute inset-0 size-full overflow-visible" aria-hidden="true">
              {ticks.map((t) => <line key={t} x1="0" x2="100%" y1={`${y(t)}%`} y2={`${y(t)}%`} className={t ? "stroke-line" : "stroke-slate-400"} />)}
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" width="100%" height="100%" className="overflow-visible">
                {series.map((s) => {
                  const points = s.values.map((v, i) => `${x(i)},${y(v)}`).join(" ");
                  return (
                    <g key={s.name}>
                      <polygon points={`${x(0)},100 ${points} ${x(labels.length - 1)},100`} className={paint[s.tone].fill} fillOpacity="0.1" />
                      <polyline points={points} fill="none" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" className={paint[s.tone].stroke} />
                    </g>
                  );
                })}
              </svg>
              {series.map((s) => <circle key={s.name} cx={`${x(labels.length - 1)}%`} cy={`${y(s.values.at(-1)!)}%`} r="4.5" strokeWidth="2" className={`${paint[s.tone].fill} stroke-canvas`} />)}
            </svg>
            <div className="absolute inset-0 flex">
              {labels.map((label, i) => (
                <div key={label} tabIndex={0} role="img" aria-label={`${label}: ${series.map((s) => `${s.values[i]} ${s.name.toLowerCase()}`).join(", ")}`} className="group relative flex-1 rounded">
                  <svg className="size-full overflow-visible opacity-0 group-hover:opacity-100 group-focus:opacity-100" aria-hidden="true">
                    <line x1="50%" x2="50%" y1="0" y2="100%" className="stroke-zinc-300" />
                    {series.map((s) => <circle key={s.name} cx="50%" cy={`${y(s.values[i])}%`} r="4.5" strokeWidth="2" className={`${paint[s.tone].fill} stroke-canvas`} />)}
                  </svg>
                  <div aria-hidden className={`pointer-events-none absolute top-0 z-10 hidden whitespace-nowrap rounded-xl bg-ink px-3 py-2 text-sm text-white shadow-pop group-hover:block group-focus:block ${i < labels.length / 2 ? "left-full" : "right-full"}`}>
                    <p className="mb-1 text-zinc-400">{label}</p>
                    {series.map((s) => <p key={s.name} className="flex items-center gap-2"><span className={`h-1 w-3 rounded-full ${paint[s.tone].dot}`} /><strong>{s.values[i]}</strong>{s.name}</p>)}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div aria-hidden className="mt-2.5 flex text-center text-xs text-muted">{labels.map((l, i) => <span key={l} className="flex flex-1 justify-center"><span className={`w-0 justify-center whitespace-nowrap ${i % every ? "hidden" : i % (every * 2) ? "hidden sm:flex" : "flex"}`}>{l}</span></span>)}</div>
        </div>
      </div>
      <ChartTable heading={heading} columns={series.map((s) => s.name)} rows={labels.map((l, i) => [l, ...series.map((s) => s.values[i])])} />
    </div>
  );
}

function ChartTable({ heading, columns, rows }: { heading: string; columns: string[]; rows: (string | number)[][] }) {
  return (
    <details className="no-print mt-4">
      <summary className="inline-block rounded text-sm font-semibold text-ink underline underline-offset-4 decoration-brand hover:decoration-2 transition-all">Show as a table</summary>
      <table className="mt-3 w-full text-left text-sm tabular-nums">
        <thead><tr>{[heading, ...columns].map((c) => <th key={c} scope="col" className="py-1 pr-4 font-semibold text-muted">{c}</th>)}</tr></thead>
        <tbody>{rows.map((r) => <tr key={r[0]} className="border-t border-line">{r.map((c, i) => <td key={i} className="py-1.5 pr-4">{c}</td>)}</tr>)}</tbody>
      </table>
    </details>
  );
}

export type Slice = { label: string; value: number; tone: ChartTone };

/** Parts of one whole. Every amount is also written in the list beside it. */
export function Donut({ data, unit, show = String }: { data: Slice[]; unit: string; show?: (value: number) => string }) {
  const total = data.reduce((n, d) => n + d.value, 0);
  if (!total) return <Empty title="Nothing to show yet" />;
  const parts = data.filter((d) => d.value > 0);
  const gap = parts.length > 1 ? 1 : 0;
  const starts = parts.map((_, i) => parts.slice(0, i).reduce((n, d) => n + (d.value / total) * 100, 0));
  return (
    <div className="flex flex-col items-center gap-6">
      <div className="relative size-44 shrink-0">
        <svg viewBox="0 0 42 42" className="size-full" role="img" aria-label={parts.map((d) => `${d.label}: ${show(d.value)}`).join(", ")}>
          <g transform="rotate(-90 21 21)">
            {parts.map((d, i) => {
              const length = Math.max(0.5, (d.value / total) * 100 - gap);
              return <circle key={d.label} cx="21" cy="21" r="17" fill="none" strokeWidth="5" pathLength="100" strokeDasharray={`${round(length)} ${round(100 - length)}`} strokeDashoffset={round(-starts[i])} className={`${paint[d.tone].stroke} transition-opacity hover:opacity-80`}><title>{`${d.label}: ${show(d.value)}`}</title></circle>;
            })}
          </g>
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"><span className={`font-bold leading-none ${show(total).length > 6 ? "text-xl" : "text-3xl"}`}>{show(total)}</span><span className="mt-1 text-sm text-muted">{unit}</span></div>
      </div>
      <ul className="w-full space-y-2">
        {data.map((d) => <li key={d.label} className="flex items-center gap-2.5"><span className={`size-3 shrink-0 rounded-sm ${paint[d.tone].dot}`} /><span className="flex-1">{d.label}</span><strong>{show(d.value)}</strong><span className="w-11 text-right text-sm text-muted tabular-nums">{Math.round((d.value / total) * 100)}%</span></li>)}
      </ul>
    </div>
  );
}

/** A small line for a KPI card. It repeats what the card says, so screen readers skip it. */
export function Sparkline({ values }: { values: number[] }) {
  const top = Math.max(1, ...values);
  const points = values.map((v, i) => [round((i / Math.max(1, values.length - 1)) * 100), round(95 - (v / top) * 85)]);
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="mt-4 h-10 w-full" aria-hidden="true">
      <polygon points={`0,100 ${points.map((p) => p.join()).join(" ")} 100,100`} className="fill-chart-1" fillOpacity="0.1" />
      <polyline points={points.map((p) => p.join()).join(" ")} fill="none" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" className="stroke-chart-1" />
    </svg>
  );
}

export const SectionTitle = ({ children, note }: { children: ReactNode; note?: string }) => (
  <div className="mb-4 mt-10 flex flex-wrap items-center gap-x-3 border-b border-line pb-3">
    <span className="mr-1 inline-block h-5 w-1 rounded-full bg-brand" aria-hidden />
    <h2 className="text-lg font-bold text-ink">{children}</h2>
    {note && <p className="text-sm text-muted">{note}</p>}
  </div>
);
