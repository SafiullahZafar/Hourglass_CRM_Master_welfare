import "server-only";
import type { Tx } from "../db";
import { UserError } from "./action";

export const publishedFields = (tx: Tx) => tx.formField.findMany({ where: { entity: "INTERACTION", status: "PUBLISHED" }, orderBy: [{ position: "asc" }, { createdAt: "asc" }] });

/** Keeps the label with the answer, so an old record stays readable after the field changes. */
export async function readCustomFields(tx: Tx, form: FormData) {
  const answers: Record<string, { label: string; value: string }> = {};
  for (const field of await publishedFields(tx)) {
    const value = String(form.get(`custom.${field.key}`) ?? "").trim().slice(0, 500);
    if (!value) {
      if (field.required) throw new UserError(`Fill in "${field.label}".`);
      continue;
    }
    const valid = field.type === "SELECT" ? field.options.includes(value) : field.type === "NUMBER" ? Number.isFinite(Number(value)) : field.type === "DATE" ? !Number.isNaN(Date.parse(value)) : true;
    if (!valid) throw new UserError(`Check the answer for "${field.label}".`);
    answers[field.key] = { label: field.label, value: field.type === "CHECKBOX" ? "Yes" : value };
  }
  return answers;
}
