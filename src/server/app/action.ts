import "server-only";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import type { FormState } from "@/lib/form-state";
import type { Permission } from "@/lib/permissions";
import { writeAudit } from "../audit";
import { can, requireBusinessUser, type BusinessUser } from "../auth/session";
import { withBusiness, type Tx } from "../db";
import { getRequestInfo } from "../request";

/** An expected problem whose message is safe to show to the user. */
export class UserError extends Error {}

type Context<T> = { tx: Tx; user: BusinessUser; data: T; businessId: string };
type Outcome = { message?: string; redirectTo?: string; targetId?: string };
type Options<S extends z.ZodType> = { permission: Permission; schema: S; audit: `${string}.${string}`; target?: string };

/** Every change goes through here: sign-in, permission, validation, one business, then the log. */
export async function run<S extends z.ZodType>(
  form: FormData,
  options: Options<S>,
  work: (context: Context<z.output<S>>) => Promise<Outcome>,
): Promise<FormState> {
  const user = await requireBusinessUser();
  const request = await getRequestInfo();
  const businessId = user.business.id;
  const entry = { businessId, userId: user.actorId, action: options.audit, targetType: options.target };
  const deny = () => withBusiness(businessId, (tx) => writeAudit(tx, request, { ...entry, result: "DENIED" }));

  if (user.viewing) {
    await deny();
    return { error: "You are viewing only. Sign in as someone who works here to make changes." };
  }
  if (!can(user, options.permission)) {
    await deny();
    return { error: "You do not have permission to do this." };
  }

  const parsed = options.schema.safeParse(formValues(form));
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues) fields[issue.path.join(".")] ??= issue.message;
    return { error: fields[""] ?? "Check the highlighted fields.", fields };
  }

  let outcome: Outcome;
  try {
    outcome = await withBusiness(businessId, async (tx) => {
      const result = await work({ tx, user, data: parsed.data, businessId });
      await writeAudit(tx, request, { ...entry, targetId: result.targetId, result: "SUCCESS" });
      return result;
    });
  } catch (error) {
    if (error instanceof UserError) {
      await deny();
      return { error: error.message };
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { error: "That already exists. Refresh the page and check." };
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2025", "P2003"].includes(error.code)) {
      return { error: "That record is not available. Refresh the page and try again." };
    }
    throw error;
  }
  revalidatePath("/", "layout");
  if (outcome.redirectTo) redirect(outcome.redirectTo);
  return { ok: Date.now(), message: outcome.message };
}

/** Empty inputs become undefined, and repeated names (checkbox groups) become arrays. */
function formValues(form: FormData) {
  const values: Record<string, unknown> = {};
  for (const key of new Set(form.keys())) {
    if (key.startsWith("$")) continue;
    const all = form.getAll(key).filter((v): v is string => typeof v === "string" && v.trim() !== "");
    values[key] = key.endsWith("[]") ? undefined : all.length > 1 ? all : all[0];
    if (key.endsWith("[]")) {
      delete values[key];
      values[key.slice(0, -2)] = all;
    }
  }
  return values;
}

export async function nextNumber(tx: Tx, businessId: string, key: string): Promise<number> {
  const rows = await tx.$queryRaw<{ value: number }[]>`
    INSERT INTO "Counter" ("businessId", "key", "value") VALUES (${businessId}::uuid, ${key}, 1)
    ON CONFLICT ("businessId", "key") DO UPDATE SET "value" = "Counter"."value" + 1 RETURNING "value"`;
  return rows[0].value;
}

export async function nextReference(tx: Tx, businessId: string, prefix: string) {
  const year = new Date().getFullYear();
  return `${prefix}-${year}-${String(await nextNumber(tx, businessId, `${prefix}-${year}`)).padStart(4, "0")}`;
}
