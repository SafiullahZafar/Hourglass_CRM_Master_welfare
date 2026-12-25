import "server-only";
import type { Tx } from "./db";

export type RequestInfo = { ip: string; userAgent: string };

/** Fixed fields only, so a password, token or typed email cannot end up in the log. */
export type AuditEntry = {
  businessId: string | null;
  userId: string | null;
  /** A fixed name such as "case.close". Never put user text here. */
  action: `${string}.${string}`;
  targetType?: string;
  targetId?: string;
  result: "SUCCESS" | "DENIED";
};

export async function writeAudit(tx: Tx, request: RequestInfo, entry: AuditEntry) {
  await tx.auditLog.createMany({ data: { ...entry, ...request } });
}
