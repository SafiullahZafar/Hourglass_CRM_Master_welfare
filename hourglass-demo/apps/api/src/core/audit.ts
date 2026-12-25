import { prisma } from "./prisma.js";
import { now } from "./clock.js";

export interface AuditInput {
  tenantId: string;
  actorStaffId?: string | null;
  action: string;
  targetType?: string;
  targetRef?: string;
  result: "SUCCESS" | "DENIED";
  reasonCategory?: string;
}

/** Append-only audit log. Never pass raw note text, secrets or file contents here. */
export async function recordAudit(input: AuditInput): Promise<void> {
  await prisma.auditEvent.create({
    data: {
      tenantId: input.tenantId,
      actorStaffId: input.actorStaffId ?? null,
      action: input.action,
      targetType: input.targetType,
      targetRef: input.targetRef,
      result: input.result,
      reasonCategory: input.reasonCategory,
      createdAt: now(),
    },
  });
}
