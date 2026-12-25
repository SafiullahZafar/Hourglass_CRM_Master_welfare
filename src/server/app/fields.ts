import { z } from "zod";
import { fromLocalInput } from "@/lib/dates";
import { values, type Option } from "@/lib/options";

const required = { error: "This is required" };
export const text = (max = 200) => z.string(required).trim().min(1, "This is required").max(max, `Use ${max} characters or fewer`);
export const maybeText = (max = 200) => z.string().trim().max(max, `Use ${max} characters or fewer`).optional().transform((v) => v || null);
export const id = z.uuid({ error: "Choose one from the list" });
export const maybeId = id.optional().transform((v) => v ?? null);
export const choice = (options: readonly Option[]) => z.enum(values(options), { error: "Choose one from the list" });
export const maybeChoice = (options: readonly Option[]) => choice(options).optional().transform((v) => v ?? null);
export const checked = z.string().optional().transform((v) => v !== undefined);
export const list = (options?: readonly Option[]) => z.array(options ? choice(options) : z.string().trim().max(120)).max(60).default([]);
export const whole = (min: number, max: number) => z.coerce.number({ error: "Enter a whole number" }).int("Enter a whole number").min(min, `Enter ${min} or more`).max(max, `Enter ${max} or less`);
/** Pounds typed by a person, stored as whole pence. */
export const pounds = z.string(required).trim().regex(/^\d{1,7}(\.\d{1,2})?$/, "Enter an amount such as 25 or 25.50").transform((v) => Math.round(Number(v) * 100));
export const day = z.iso.date({ error: "Enter a date" }).transform((v) => new Date(`${v}T00:00:00Z`));
export const maybeDay = day.optional().transform((v) => v ?? null);
export const time = z.string({ error: "Enter a date and time" }).regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Enter a date and time")
  .refine((v) => !Number.isNaN(Date.parse(`${v}Z`)), "Enter a real date and time").transform(fromLocalInput);
export const maybeTime = time.optional();
export const email = z.string(required).trim().toLowerCase().pipe(z.email({ error: "Enter an email address" }));
