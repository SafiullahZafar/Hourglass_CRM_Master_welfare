import "server-only";
import type { Tx } from "./db";

export type RequestInfo = { ip: string; userAgent: string };

/** Fixed fields only, so a password, token or typed email cannot end up in the log. */
export type AuditEntry = {
  businessId: string | null;
  userId: string | null;
  action: "auth.login" | "auth.logout" | "auth.rate_limited" | "auth.password_change";
  result: "SUCCESS" | "DENIED";
};

export async function writeAudit(tx: Tx, request: RequestInfo, entry: AuditEntry) {
  await tx.auditLog.createMany({ data: { ...entry, ...request } });
}
