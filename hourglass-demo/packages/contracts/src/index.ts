import { z } from "zod";

/**
 * Shared types and Zod contracts between apps/api and apps/web.
 * Status: pages 01, 02, 03 and the advice-only (INTERACTION_ONLY) path of 04
 * are implemented end-to-end. The full 24-page/7-role matrix below is the
 * authoritative permissions target for the whole build (see
 * docs/build-status.md for what's actually wired up today).
 */

export const ROLE_CODES = ["H", "W", "V", "L", "M", "T", "A"] as const;
export type RoleCode = (typeof ROLE_CODES)[number];

export const ROLE_LABELS: Record<RoleCode, string> = {
  H: "Helpline adviser",
  W: "Frontline services officer",
  V: "Specialist domestic abuse adviser (IDVA)",
  L: "Frontline / safeguarding lead",
  M: "Reporting manager",
  T: "Training and finance coordinator",
  A: "System administrator",
};

export const PAGE_IDS = [
  "01","02","03","04","05","06","07","08","09","10","11","12",
  "13","14","15","16","17","18","19","20","21","22","23","24",
] as const;
export type PageId = (typeof PAGE_IDS)[number];

/** "-" denies the route entirely. Anything else is the permitted workflow mode. */
export const PAGE_ROLE_MATRIX: Record<PageId, Record<RoleCode, string>> = {
  "01": { H: "sign-in", W: "sign-in", V: "sign-in", L: "sign-in", M: "sign-in", T: "sign-in", A: "sign-in" },
  "02": { H: "helpline", W: "my workload", V: "specialist", L: "team", M: "overview", T: "operations", A: "system" },
  "03": { H: "claim", W: "-", V: "-", L: "manage", M: "-", T: "-", A: "-" },
  "04": { H: "intake", W: "assigned", V: "assigned", L: "intake", M: "-", T: "-", A: "-" },
  "05": { H: "intake", W: "linked", V: "linked", L: "team+merge", M: "-", T: "-", A: "-" },
  "06": { H: "limited", W: "linked", V: "linked", L: "team", M: "-", T: "-", A: "-" },
  "07": { H: "summary", W: "assigned", V: "assigned", L: "team", M: "-", T: "-", A: "-" },
  "08": { H: "intake", W: "assigned", V: "specialist", L: "team", M: "-", T: "-", A: "-" },
  "09": { H: "initial", W: "assess", V: "assess", L: "review", M: "-", T: "-", A: "-" },
  "10": { H: "submit", W: "assigned", V: "assigned", L: "allocate", M: "-", T: "-", A: "-" },
  "11": { H: "own", W: "own", V: "own", L: "team", M: "-", T: "-", A: "-" },
  "12": { H: "helpline", W: "own", V: "own", L: "team-csv", M: "aggregate-csv", T: "training-csv", A: "system" },
  "13": { H: "helpline", W: "assigned", V: "assigned", L: "team", M: "-", T: "-", A: "-" },
  "14": { H: "read", W: "read", V: "read", L: "maintain", M: "-", T: "-", A: "-" },
  "15": { H: "-", W: "-", V: "-", L: "-", M: "-", T: "manage", A: "-" },
  "16": { H: "-", W: "-", V: "-", L: "-", M: "-", T: "manage", A: "-" },
  "17": { H: "-", W: "-", V: "-", L: "-", M: "-", T: "manage", A: "-" },
  "18": { H: "-", W: "-", V: "-", L: "team", M: "-", T: "training", A: "-" },
  "19": { H: "-", W: "-", V: "-", L: "allocate", M: "-", T: "-", A: "-" },
  "20": { H: "-", W: "-", V: "-", L: "-", M: "-", T: "-", A: "manage" },
  "21": { H: "-", W: "-", V: "-", L: "-", M: "-", T: "-", A: "manage" },
  "22": { H: "-", W: "-", V: "-", L: "-", M: "-", T: "-", A: "manage" },
  "23": { H: "-", W: "-", V: "-", L: "team-log", M: "-", T: "-", A: "metadata" },
  "24": { H: "-", W: "-", V: "-", L: "requests", M: "-", T: "-", A: "settings" },
};

/** Expected signed-in route sets, written independently of the registry (per spec). */
export const EXPECTED_ROLE_ROUTES: Record<RoleCode, PageId[]> = {
  H: ["02","03","04","05","06","07","08","09","10","11","12","13","14"],
  W: ["02","04","05","06","07","08","09","10","11","12","13","14"],
  V: ["02","04","05","06","07","08","09","10","11","12","13","14"],
  L: ["02","03","04","05","06","07","08","09","10","11","12","13","14","18","19","23","24"],
  M: ["02","12"],
  T: ["02","12","15","16","17","18"],
  A: ["02","12","20","21","22","23","24"],
};

export function isPageAllowedForRole(page: PageId, role: RoleCode): boolean {
  return PAGE_ROLE_MATRIX[page][role] !== "-";
}

// ---- Capability names used by the API policy registry (increment 1 subset) ----
export const CAPABILITIES = {
  INBOX_CLAIM: "inbox.claim",
  INBOX_RELEASE: "inbox.release",
  INBOX_MARK_DUPLICATE: "inbox.markDuplicate",
  INTERACTION_DRAFT_CREATE: "interactionDraft.create",
  INTERACTION_DRAFT_EDIT: "interactionDraft.edit",
  INTERACTION_SUBMIT: "interaction.submit",
  HOME_VIEW: "home.view",
} as const;
export type CapabilityName = (typeof CAPABILITIES)[keyof typeof CAPABILITIES];

// ---- Auth ----
export const LoginRequestSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1).max(200),
});
export type LoginRequest = z.infer<typeof LoginRequestSchema>;

export const DemoSessionRequestSchema = z.object({
  personaEmail: z.string().trim().toLowerCase().email(),
});
export type DemoSessionRequest = z.infer<typeof DemoSessionRequestSchema>;

// ---- Interaction drafts / page 04 (advice-only path implemented first) ----
export const ChannelSchema = z.enum([
  "PHONE", "EMAIL", "SMS", "INSTANT_MESSAGE", "CHATBOT", "LETTER", "KNOWLEDGE_BANK", "EXTERNAL_REFERRAL",
]);
export const DirectionSchema = z.enum(["INBOUND", "OUTBOUND"]);
export const EnquiryTypeSchema = z.enum(["GENERAL", "ABUSE_CONCERN", "SIGNPOSTING", "OTHER"]);
export const UnknownableSchema = z.enum(["YES", "NO", "UNKNOWN"]);
export const DispositionSchema = z.enum(["INTERACTION_ONLY", "LINK", "CREATE"]);

export const InteractionDraftStateSchema = z.object({
  receivedAt: z.string().datetime().optional(),
  channel: ChannelSchema.optional(),
  direction: DirectionSchema.optional(),
  withinRemit: z.boolean().optional(),
  outsideRemitReason: z.string().min(1).max(500).optional(),
  enquiryType: EnquiryTypeSchema.optional(),
  domesticAbuse: UnknownableSchema.optional(),
  anonymous: z.boolean().optional(),
  summary: z.string().min(1).max(2000).optional(),
  advice: z.string().min(1).max(2000).optional(),
  disposition: DispositionSchema.optional(),
  personId: z.string().uuid().nullable().optional(),
  caseId: z.string().uuid().nullable().optional(),
  caseworkRequired: z.boolean().optional(),
  adultSafeguardingReferral: z.boolean().optional(),
});
export type InteractionDraftState = z.infer<typeof InteractionDraftStateSchema>;

export const InteractionSubmitRequestSchema = z.object({
  expectedVersion: z.number().int().min(1),
  channel: ChannelSchema,
  direction: DirectionSchema,
  receivedAt: z.string().datetime(),
  withinRemit: z.boolean(),
  outsideRemitReason: z.string().min(1).max(500).optional(),
  enquiryType: EnquiryTypeSchema,
  domesticAbuse: UnknownableSchema,
  anonymous: z.boolean(),
  summary: z.string().min(1).max(2000),
  advice: z.string().min(1).max(2000).optional(),
  disposition: DispositionSchema,
  personId: z.string().uuid().nullable(),
  caseId: z.string().uuid().nullable(),
  caseworkRequired: z.boolean(),
  adultSafeguardingReferral: z.boolean(),
}).superRefine((val, ctx) => {
  if (!val.withinRemit && !val.outsideRemitReason) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["outsideRemitReason"], message: "Reason required when outside remit" });
  }
  if (val.disposition === "LINK" && !val.caseId) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["caseId"], message: "caseId required for LINK" });
  }
  if (val.disposition === "CREATE" && val.caseId) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["caseId"], message: "CREATE must not reuse an existing caseId" });
  }
});
export type InteractionSubmitRequest = z.infer<typeof InteractionSubmitRequestSchema>;

export const InboxDuplicateRequestSchema = z.object({
  originalInboxItemId: z.string().uuid(),
  reason: z.string().min(1).max(500),
});

export interface ApiSuccess<T> {
  data: T;
  requestId: string;
}
export interface ApiError {
  error: { code: string; message: string; fieldErrors?: Record<string, string[]> };
  requestId: string;
}
