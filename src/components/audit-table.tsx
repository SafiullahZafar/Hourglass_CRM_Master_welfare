import type { AuditLog } from "@/generated/prisma/client";
import { auditLabel, browserName } from "@/lib/audit-labels";
import { formatDateTime } from "@/lib/dates";
import { Badge, Empty, Table, Two } from "./ui";

export function AuditTable({ rows, names, place }: { rows: AuditLog[]; names: Map<string, string>; place?: (row: AuditLog) => string }) {
  return (
    <Table caption="Activity log" columns={["When", "Who", "What", { label: "Result", hide: "md" }, { label: "From", hide: "lg" }]} empty={<Empty title="Nothing in the log matches" />}
      rows={rows.map((r) => ({ key: r.id, cells: [
        <span key="w" className="whitespace-nowrap">{formatDateTime(r.createdAt)}</span>, <Two key="n" sub={place?.(r)}>{r.userId ? (names.get(r.userId) ?? "Removed account") : "Not signed in"}</Two>,
        <Two key="a" sub={r.targetId && `Record ${r.targetId.slice(0, 8)}`}>{auditLabel(r.action)}</Two>, <Badge key="r" tone={r.result === "SUCCESS" ? "green" : "red"}>{r.result === "SUCCESS" ? "Allowed" : "Refused"}</Badge>, <Two key="i" sub={browserName(r.userAgent)}>{r.ip === "direct" ? "This computer or network" : r.ip}</Two>,
      ] }))} />
  );
}
