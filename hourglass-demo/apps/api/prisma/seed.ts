// Seeds the demo database ONLY if it is empty, so re-running demo:setup is safe.
// Fictional data only -- example.invalid emails, invented names, no real records.
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../src/core/auth.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const envPath = path.join(here, "..", ".env");
if (existsSync(envPath)) {
  process.loadEnvFile(envPath);
}

const prisma = new PrismaClient();
const TENANT_ID = process.env.TENANT_ID ?? "hourglass-demo-tenant";
const DEMO_PASSWORD = "DemoPass!123"; // fictional demo-only password, documented in README

async function main() {
  const staffCount = await prisma.staff.count();
  if (staffCount > 0) {
    console.log(`[seed] Database already has ${staffCount} staff rows -- skipping seed (idempotent).`);
    return;
  }

  console.log("[seed] Seeding fictional demo data...");

  const north = await prisma.team.create({ data: { name: "Hourglass North" } });
  const south = await prisma.team.create({ data: { name: "Hourglass South" } });

  const passwordHash = hashPassword(DEMO_PASSWORD);
  const personas: Array<{ email: string; displayName: string; roleCode: string; teamId: string }> = [
    { email: "h@demo.invalid", displayName: "Hana Demo", roleCode: "H", teamId: north.id },
    { email: "w@demo.invalid", displayName: "Will Demo", roleCode: "W", teamId: north.id },
    { email: "v@demo.invalid", displayName: "Vera Demo", roleCode: "V", teamId: north.id },
    { email: "l@demo.invalid", displayName: "Leah Demo", roleCode: "L", teamId: north.id },
    { email: "m@demo.invalid", displayName: "Morgan Demo", roleCode: "M", teamId: north.id },
    { email: "t@demo.invalid", displayName: "Tara Demo", roleCode: "T", teamId: north.id },
    { email: "a@demo.invalid", displayName: "Amir Demo", roleCode: "A", teamId: north.id },
    // Second specialist + second team, for the future capacity-race test (increment 3).
    { email: "v2@demo.invalid", displayName: "Vikram Demo", roleCode: "V", teamId: south.id },
  ];

  for (const p of personas) {
    await prisma.staff.create({
      data: { tenantId: TENANT_ID, email: p.email, displayName: p.displayName, roleCode: p.roleCode, teamId: p.teamId, passwordHash },
    });
  }

  // DEMO-02: anonymous training-materials enquiry (advice-only path, no person/case).
  await prisma.inboxItem.create({
    data: {
      tenantId: TENANT_ID,
      teamId: north.id,
      providerEventKey: "seed:demo-02",
      channel: "PHONE",
      direction: "INBOUND",
      receivedAt: new Date(),
      summary: "Anonymous caller asked where to find training materials.",
      status: "NEW",
      priority: "GREEN",
    },
  });

  // DEMO-01 fixtures: Alex Reed (existing, completed case), Taylor Reed (new caller),
  // Jordan Reed (unrelated person with the same surname, to exercise safe matching).
  const alexParty = await prisma.party.create({ data: { tenantId: TENANT_ID, kind: "PERSON" } });
  const alex = await prisma.person.create({
    data: { partyId: alexParty.id, tenantId: TENANT_ID, firstName: "Alex", lastName: "Reed", safeContactStatus: "UNKNOWN" },
  });
  const jordanParty = await prisma.party.create({ data: { tenantId: TENANT_ID, kind: "PERSON" } });
  await prisma.person.create({
    data: { partyId: jordanParty.id, tenantId: TENANT_ID, firstName: "Jordan", lastName: "Reed", safeContactStatus: "UNKNOWN" },
  });
  const taylorParty = await prisma.party.create({ data: { tenantId: TENANT_ID, kind: "PERSON" } });
  await prisma.person.create({
    data: { partyId: taylorParty.id, tenantId: TENANT_ID, firstName: "Taylor", lastName: "Reed", safeContactStatus: "UNKNOWN" },
  });

  const completedCase = await prisma.caseRecord.create({
    data: { tenantId: TENANT_ID, reference: "HG-2027-0001", teamId: north.id, stage: "COMPLETED", concernType: "FINANCIAL_ABUSE" },
  });
  await prisma.caseParticipant.create({ data: { caseId: completedCase.id, partyId: alexParty.id, role: "VICTIM_SURVIVOR" } });

  await prisma.inboxItem.create({
    data: {
      tenantId: TENANT_ID,
      teamId: north.id,
      providerEventKey: "seed:demo-01",
      channel: "PHONE",
      direction: "INBOUND",
      receivedAt: new Date(),
      summary: "Taylor Reed calls about a possible financial loss involving an older relative, Alex Reed.",
      status: "NEW",
      priority: "RED",
    },
  });

  // DEMO-03 placeholder: existing open case shell. Referral/task detail is deferred to
  // increment 2-4 (Referral/Task tables don't exist yet) -- see docs/build-status.md.
  await prisma.caseRecord.create({
    data: { tenantId: TENANT_ID, reference: "HG-2027-0002", teamId: south.id, stage: "OPEN", concernType: "ADULT_SAFEGUARDING" },
  });

  console.log("[seed] Done. Demo login password for all seeded accounts:", DEMO_PASSWORD);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
