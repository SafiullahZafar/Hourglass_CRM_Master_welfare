const ZONE = "Europe/London";
const format = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { timeZone: ZONE, ...options });
const date = format({ day: "2-digit", month: "short", year: "numeric" });
const dateTime = format({ day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
const long = format({ weekday: "long", day: "numeric", month: "long", year: "numeric" });
const parts = format({ year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

export const formatDate = (d: Date | null | undefined) => (d ? date.format(d) : "Not set");
export const formatDateTime = (d: Date | null | undefined) => (d ? dateTime.format(d) : "Not set");
export const formatLongDate = (d: Date) => long.format(d);

/** London wall-clock time as "2027-01-08T14:30", the format of a datetime-local input. */
export function toLocalInput(d: Date) {
  const p = Object.fromEntries(parts.formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}
export const toDateInput = (d: Date) => toLocalInput(d).slice(0, 10);

/** Reads a datetime-local value as London time, including summer time. */
export function fromLocalInput(value: string) {
  const asUtc = new Date(`${value}Z`);
  const shift = new Date(`${toLocalInput(asUtc)}Z`).getTime() - asUtc.getTime();
  return new Date(asUtc.getTime() - shift);
}

export function ago(d: Date) {
  const minutes = Math.max(0, Math.round((Date.now() - d.getTime()) / 60_000));
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 1440) return `${Math.round(minutes / 60)} hr ago`;
  const days = Math.round(minutes / 1440);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}
export const daysSince = (d: Date) => Math.max(0, Math.floor((Date.now() - d.getTime()) / 86_400_000));
export const addDays = (days: number, from = new Date()) => new Date(from.getTime() + days * 86_400_000);
