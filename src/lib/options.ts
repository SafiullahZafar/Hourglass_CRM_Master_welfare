export type Option = readonly [value: string, label: string];
const same = (values: string[]): Option[] => values.map((v) => [v, v]);

export const CHANNELS = same(["Telephone", "Email", "Chat", "SMS", "Letter", "Chatbot", "Referral", "Out-of-hours"]);
export const DIRECTIONS: Option[] = [["INBOUND", "Inbound"], ["OUTBOUND", "Outbound"]];
export const CONCERNS = same(["Financial abuse", "Psychological abuse", "Neglect", "Physical abuse", "Coercive control", "Sexual abuse", "Not yet clear"]);
export const ENQUIRY_TYPES = same(["Abuse concern", "General enquiry", "Follow-up", "Professional advice"]);
export const NATIONS = same(["England", "Scotland", "Wales", "Northern Ireland"]);
export const YES_NO_UNKNOWN: Option[] = [["YES", "Yes"], ["NO", "No"], ["UNKNOWN", "Not known"]];
export const PRIORITIES: Option[] = [["RED", "Urgent"], ["AMBER", "Soon"], ["GREEN", "Routine"]];
export const RISKS: Option[] = [["STANDARD", "Standard"], ["MEDIUM", "Medium"], ["HIGH", "High"]];
export const SAFETY: Option[] = [["UNKNOWN", "Not known yet"], ["SAFE", "Safe to contact"], ["RESTRICTED", "Safe with limits"], ["PROHIBITED", "Do not contact"]];
export const STAGES: Option[] = [
  ["NEW", "New concern"], ["WAITING", "Waiting for assessor"], ["ASSESSMENT", "Being assessed"], ["REVIEW", "Lead review"],
  ["READY", "Ready to assign"], ["ACTIVE", "Active"], ["CLOSURE_REQUESTED", "Closure requested"], ["CLOSED", "Closed"],
];
export const PARTICIPANT_ROLES = same(["Victim-survivor", "Concerned other", "Professional", "Alleged perpetrator"]);
export const INDICATORS = same([
  "Isolation from friends or family", "Financial control", "Threats made", "Physical harm", "Weapons mentioned", "Children at or visiting the address",
  "Mental health concern", "Dependence on the other person for care",
]);
export const TASK_TYPES = same(["Callback", "Assessment", "Referral check", "Review"]);
export const REFERRAL_TYPES: Option[] = [["ADULT_SAFEGUARDING", "Adult safeguarding"], ["MARAC", "MARAC"], ["OUTGOING", "Other agency"]];
export const REFERRAL_STATUSES: Option[] = [["SENT", "Recorded, awaiting reply"], ["ACKNOWLEDGED", "Acknowledged"], ["COMPLETE", "Complete"], ["DECLINED", "Declined"]];
export const REQUEST_STEPS: Option[] = [
  ["RECEIVED", "Received"], ["IDENTITY", "Checking identity"], ["REVIEW", "Under review"], ["REDACTION", "Redaction checked"], ["COMPLETE", "Complete"],
];
export const CONNECTORS = [
  ["Circle Cloud", "Telephone calls into the inbox"], ["Microsoft 365", "Email and staff sign-in"], ["Tawk.to", "Website chat"], ["SMS", "Text messages"],
  ["Eventbrite", "Training bookings"], ["Out-of-hours service", "Night-time handovers"], ["Reporting", "Totals for reporting tools"],
] as const;

export const labelOf = (options: readonly Option[], value: string | null | undefined) => options.find(([v]) => v === value)?.[1] ?? value ?? "Not set";
export const values = (options: readonly Option[]) => options.map(([v]) => v) as [string, ...string[]];
export const money = (pence: number) => new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(pence / 100);
/** Discount first, then tax rounded half up. */
export function invoiceTotals(i: { quantity: number; unitPence: number; discountPence: number; taxBasisPoints: number; payments: { amountPence: number }[] }) {
  const subtotal = i.quantity * i.unitPence;
  const net = subtotal - i.discountPence;
  const tax = Math.floor((net * i.taxBasisPoints + 5000) / 10000);
  const paid = i.payments.reduce((sum, p) => sum + p.amountPence, 0);
  return { subtotal, tax, total: net + tax, paid, balance: net + tax - paid };
}
