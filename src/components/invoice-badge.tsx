import { invoiceTotals } from "@/lib/options";
import { Badge, type Tone } from "./ui";

type Bill = Parameters<typeof invoiceTotals>[0] & { status: string; dueAt: Date | null };
export function invoiceState(i: Bill): "DRAFT" | "UNPAID" | "PART" | "OVERDUE" | "PAID" | "VOID" {
  if (i.status === "DRAFT" || i.status === "VOID") return i.status;
  const { paid, balance } = invoiceTotals(i);
  if (balance <= 0) return "PAID";
  if (i.dueAt && i.dueAt.getTime() + 86_400_000 < Date.now()) return "OVERDUE";
  return paid > 0 ? "PART" : "UNPAID";
}
const looks: Record<ReturnType<typeof invoiceState>, [Tone, string]> = { DRAFT: ["neutral", "Draft"], UNPAID: ["blue", "Unpaid"], PART: ["amber", "Part paid"], OVERDUE: ["red", "Overdue"], PAID: ["green", "Paid"], VOID: ["neutral", "Void"] };
export const InvoiceBadge = ({ invoice }: { invoice: Bill }) => { const [tone, label] = looks[invoiceState(invoice)]; return <Badge tone={tone}>{label}</Badge>; };
