import "server-only";
import type { Option } from "@/lib/options";
import type { Tx } from "../db";
import { caseworkers, OPEN_STAGES } from "./access";

export type Search = Promise<Record<string, string | string[] | undefined>>;
/** Reads one filter and ignores anything that is not a listed choice. */
export const pickOne = (value: string | string[] | undefined, options: readonly Option[]) => options.find(([v]) => v === value)?.[0];
export const pageNumber = (value: string | string[] | undefined) => Math.min(10_000, Math.max(1, Math.trunc(Number(value)) || 1));
export const query = (params: Record<string, string | number | undefined>) => {
  const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== "").map(([k, v]) => [k, String(v)]));
  return q.size ? `?${q}` : "";
};
export const fullName = (p: { firstName: string; lastName: string }) => `${p.firstName} ${p.lastName}`;
export const isUuid = (v: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);

export async function officers(tx: Tx) {
  const staff = await tx.user.findMany({ where: caseworkers, select: { id: true, name: true, capacity: true, role: { select: { name: true } } }, orderBy: { name: "asc" } });
  const counts = await tx.case.groupBy({ by: ["ownerId"], where: { stage: { in: OPEN_STAGES }, ownerId: { not: null } }, _count: true });
  return staff.map((s) => ({ ...s, open: counts.find((c) => c.ownerId === s.id)?._count ?? 0 }));
}
export const officerOptions = (list: Awaited<ReturnType<typeof officers>>): Option[] => list.map((o) => [o.id, `${o.name}, ${o.open} of ${o.capacity} cases${o.open >= o.capacity ? " (full)" : ""}`]);

export const victimName = { where: { role: "Victim-survivor" }, take: 1, orderBy: { createdAt: "asc" }, select: { person: { select: { id: true, firstName: true, lastName: true, contactSafety: true } } } } as const;
