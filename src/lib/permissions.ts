export const PERMISSIONS = {
  "inbox.view": "See the inbox",
  "inbox.claim": "Claim enquiries",
  "inbox.manage": "Release and mark duplicates",
  "interaction.create": "Log interactions",
  "interaction.view": "See interaction history",
  "person.view": "See people",
  "person.edit": "Add and edit people",
  "person.sensitive": "See medical and other sensitive details",
  "case.view": "See cases",
  "case.view_all": "See every case, not only assigned ones",
  "case.detail": "Open full case records",
  "case.edit": "Work on cases and request closure",
  "case.close": "Approve case closure",
  "note.restricted": "Read and write restricted notes",
  "assessment.submit": "Record risk assessments",
  "assessment.review": "Approve risk assessments",
  "referral.view": "See referrals",
  "referral.create": "Create referrals",
  "referral.allocate": "Allocate and assign work",
  "task.view": "Use tasks",
  "task.team": "See the whole team's tasks",
  "directory.view": "See the referral directory",
  "directory.edit": "Maintain the referral directory",
  "workload.view": "See team workload",
  "report.casework": "Casework reports",
  "report.training": "Training and finance reports",
  "report.system": "System reports",
  "report.export": "Download reports",
  "training.manage": "Manage training bookings",
  "agreement.manage": "Manage service agreements",
  "invoice.manage": "Manage invoices",
  "activity.manage": "Manage events and resources",
  "user.manage": "Manage employees",
  "role.manage": "Manage roles",
  "form.manage": "Manage form fields",
  "connection.manage": "Manage connections",
  "audit.view": "See the activity log",
  "governance.requests": "Handle information requests",
  "governance.settings": "Set retention rules",
} as const;

export type Permission = keyof typeof PERMISSIONS;
export const ALL_PERMISSIONS = Object.keys(PERMISSIONS) as Permission[];
export const isPermission = (value: string): value is Permission => value in PERMISSIONS;

const casework: Permission[] = [
  "interaction.create", "interaction.view", "person.view", "person.edit", "person.sensitive", "case.view", "case.detail",
  "case.edit", "assessment.submit", "referral.view", "referral.create", "task.view", "directory.view", "report.casework",
];

export type RoleTemplate = { code: string; name: string; description: string; person: string; permissions: Permission[] };

/** Starting roles for every Hourglass workspace. Owners can change them. */
export const ROLE_TEMPLATES: RoleTemplate[] = [
  {
    code: "HELPLINE", name: "Helpline adviser", description: "Answers enquiries and passes concerns to the team", person: "Hana Whitlock",
    permissions: ["inbox.view", "inbox.claim", "interaction.create", "interaction.view", "person.view", "person.edit", "case.view",
      "case.view_all", "referral.view", "referral.create", "task.view", "directory.view", "report.casework"],
  },
  { code: "FRONTLINE", name: "Frontline officer", description: "Assesses risk and works on assigned cases", person: "Will Achterberg", permissions: casework },
  { code: "SPECIALIST", name: "Specialist adviser (IDVA)", description: "Handles specialist domestic abuse casework", person: "Vera Lindqvist", permissions: [...casework, "note.restricted"] },
  {
    code: "LEAD", name: "Safeguarding lead", description: "Reviews risk, allocates work and approves closure", person: "Leah Marchetti",
    permissions: [...casework, "note.restricted", "inbox.view", "inbox.claim", "inbox.manage", "case.view_all", "case.close", "assessment.review",
      "referral.allocate", "task.team", "directory.edit", "workload.view", "activity.manage", "report.export", "audit.view", "governance.requests"],
  },
  { code: "REPORTING", name: "Reporting manager", description: "Sees totals only, never personal records", person: "Morgan Adeyemi", permissions: ["report.casework", "report.export"] },
  {
    code: "TRAINING", name: "Training and finance", description: "Runs bookings, agreements and invoices", person: "Tara Venkatesan",
    permissions: ["training.manage", "agreement.manage", "invoice.manage", "activity.manage", "report.training", "report.export"],
  },
  {
    code: "ADMIN", name: "System administrator", description: "Manages accounts and settings, without case access", person: "Amir Castellanos",
    permissions: ["user.manage", "role.manage", "form.manage", "connection.manage", "audit.view", "governance.settings", "report.system"],
  },
];
