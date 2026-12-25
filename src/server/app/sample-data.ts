import "server-only";
import { randomUUID } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { ROLE_TEMPLATES } from "@/lib/permissions";
import type { Tx } from "../db";

const DAY = 86_400_000;
const FIRST = ["Margaret", "Arthur", "Doreen", "Kenneth", "Sylvia", "Ronald", "Beryl", "Harjit", "Iris", "Desmond", "Olive", "Winston", "Edna", "Farida", "Cyril", "Gwen", "Stanley", "Nora", "Trevor", "Amina"];
const LAST = ["Ashdown", "Pritchard", "Okonkwo", "Fairweather", "MacLeod", "Bhatt", "Thornbury", "Llewellyn", "Sinclair", "Devereux", "Hargreave", "Quinnell"];
const PLACES = [
  ["England", "Millbrook", "Northmoor Council"], ["Scotland", "Glenfarrow", "Strathvale Council"],
  ["Wales", "Pentrefelin", "Cwmdare Council"], ["Northern Ireland", "Ballycarrow", "Lough Erin Council"], ["England", "Ashcombe", "Eastmere Council"],
];
const CONCERNS = ["Financial abuse", "Psychological abuse", "Neglect", "Physical abuse", "Coercive control"];
const SUMMARIES: Record<string, string> = {
  "Financial abuse": "Family member is concerned about unexplained withdrawals and pressure to change a will.",
  "Psychological abuse": "Caller describes daily criticism and being stopped from seeing friends.",
  Neglect: "Neighbour reports missed meals and medication since a change of carer.",
  "Physical abuse": "Bruising noticed by a visiting friend. The person asked for a private conversation.",
  "Coercive control": "Phone and post are being checked by a relative living in the home.",
};
const CHANNELS = ["Telephone", "Telephone", "Telephone", "Email", "Chat", "SMS", "Letter"];

/** Repeatable "random" numbers, so every demo starts the same. */
function sequence(seed: number) {
  return (max: number) => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return Math.floor((seed / 2147483648) * max);
  };
}

export async function createRoles(tx: Tx, businessId: string) {
  const roles = ROLE_TEMPLATES.map(({ code, name, description, permissions }) => ({ id: randomUUID(), businessId, code, name, description, permissions }));
  await tx.role.createMany({ data: roles });
  return new Map(roles.map((r) => [r.code, r.id]));
}

/** Fills a new demo workspace with invented people and records. */
export async function fillDemo(tx: Tx, businessId: string, demoNumber: number, passwordHash: string) {
  const pick = sequence(7);
  const from = <T,>(list: readonly T[]) => list[pick(list.length)];
  const now = Date.now();
  const at = (days: number, hours = 0) => new Date(now + days * DAY + hours * 3_600_000);
  /** Appointments start on the hour. */
  const onTheHour = (date: Date) => new Date(Math.floor(date.getTime() / 3_600_000) * 3_600_000);
  const roles = await createRoles(tx, businessId);

  const staff = [
    { key: "OWNER", name: "Olivia Hartnell", type: "OWNER" as const, roleId: null },
    ...ROLE_TEMPLATES.map((r) => ({ key: r.code, name: r.person, type: "EMPLOYEE" as const, roleId: roles.get(r.code)! })),
    { key: "SPECIALIST2", name: "Vikram Osei", type: "EMPLOYEE" as const, roleId: roles.get("SPECIALIST")! },
    { key: "FRONTLINE2", name: "Wanda Kerrigan", type: "EMPLOYEE" as const, roleId: roles.get("FRONTLINE")! },
  ].map((s) => ({ ...s, id: randomUUID() }));
  await tx.user.createMany({
    data: staff.map(({ key, ...s }) => ({
      ...s, businessId, passwordHash, mustChangePassword: false, email: `${key.toLowerCase()}@demo-${demoNumber}.invalid`,
    })),
  });
  const id = Object.fromEntries(staff.map((s) => [s.key, s.id]));

  const people = Array.from({ length: 120 }, (_, i) => {
    const [nation, town, localAuthority] = PLACES[i % PLACES.length];
    const named = [["Alex", "Reed"], ["Taylor", "Reed"], ["Jordan", "Reed"]][i];
    const safety = i === 0 ? "RESTRICTED" : ["SAFE", "SAFE", "RESTRICTED", "UNKNOWN", "PROHIBITED"][i % 5];
    return {
      id: randomUUID(), businessId, createdAt: at(-200 + i),
      firstName: named?.[0] ?? FIRST[i % FIRST.length], lastName: named?.[1] ?? LAST[(i * 5 + Math.floor(i / 20)) % LAST.length],
      dob: i === 1 ? null : new Date(Date.UTC(1934 + (i % 22), i % 12, 1 + (i % 27))), nation, town, localAuthority,
      phone: `01632 960${String(100 + i)}`, email: `person${i + 1}@example.invalid`,
      contactSafety: safety, safeChannel: safety === "PROHIBITED" ? null : "Telephone",
      safeWindow: safety === "RESTRICTED" ? "Weekdays, 10:00 to 12:00" : null,
      contactNote: safety === "RESTRICTED" ? "Do not leave a voicemail. Ask for the person by first name only." : null,
      medical: i % 4 === 0 ? "Arthritis. Uses a walking frame." : null, careNeeds: i % 6 === 0 ? "Daily visiting carer" : null,
      accessNeeds: i % 7 === 0 ? "Hearing loop" : null, gender: i % 2 ? "Male" : "Female",
    };
  });
  await tx.person.createMany({ data: people });

  const STAGES = ["WAITING", "ASSESSMENT", "REVIEW", "ACTIVE", "CLOSURE_REQUESTED", "CLOSED"];
  const cases = Array.from({ length: 64 }, (_, i) => {
    // The first specialist is full (18 open cases); the second has room.
    const stage = i < 18 ? "ACTIVE" : i < 25 ? "ACTIVE" : i < 31 ? "ACTIVE" : i < 36 ? STAGES[0] : i < 40 ? STAGES[1] : i < 43 ? STAGES[2] : i < 46 ? STAGES[4] : STAGES[5];
    const ownerId = i < 18 ? id.SPECIALIST2 : i < 25 ? id.SPECIALIST : i < 31 ? id.FRONTLINE : i < 43 ? null : i < 46 ? id.SPECIALIST : from([id.SPECIALIST, id.FRONTLINE, id.FRONTLINE2]);
    const concernType = i === 63 ? "Financial abuse" : CONCERNS[i % CONCERNS.length];
    const opened = stage === "CLOSED" ? -120 + pick(60) : stage === "ACTIVE" ? -50 + pick(40) : -9 + pick(8);
    const riskLevel = ["WAITING", "ASSESSMENT"].includes(stage) ? null : from(["STANDARD", "MEDIUM", "MEDIUM", "HIGH"]);
    return {
      id: randomUUID(), businessId, reference: `HG-${new Date().getFullYear()}-${String(i + 1).padStart(4, "0")}`,
      concernType, domesticAbuse: concernType === "Coercive control" ? "YES" : from(["NO", "UNKNOWN", "YES"]), summary: SUMMARIES[concernType],
      priority: riskLevel === "HIGH" ? "RED" : from(["AMBER", "AMBER", "GREEN", "RED"]), riskLevel, stage, ownerId,
      assessorId: ["ASSESSMENT", "REVIEW"].includes(stage) ? (i % 2 ? id.FRONTLINE : id.FRONTLINE2) : null,
      nation: people[i === 63 ? 0 : i + 3].nation, openedAt: at(opened), lastContactAt: at(Math.min(-1, opened + pick(10))),
      closedAt: stage === "CLOSED" ? at(opened + 20 + pick(30)) : null, closureNote: stage === "CLOSED" ? "Support plan completed and helpline details given." : null,
    };
  });
  await tx.case.createMany({ data: cases });
  await tx.counter.create({ data: { businessId, key: `HG-${new Date().getFullYear()}`, value: 64 } });
  const victim = (i: number) => people[i === 63 ? 0 : i + 3];
  await tx.caseParticipant.createMany({
    data: cases.flatMap((c, i) => [
      { businessId, caseId: c.id, personId: victim(i).id, role: "Victim-survivor" },
      ...(i % 3 === 0 ? [{ businessId, caseId: c.id, personId: people[70 + (i % 45)].id, role: "Concerned other" }] : []),
      ...(i % 5 === 0 ? [{ businessId, caseId: c.id, personId: people[72 + (i % 45)].id, role: "Alleged perpetrator" }] : []),
    ]),
  });
  await tx.relationship.create({ data: { businessId, fromId: people[1].id, toId: people[0].id, type: "Niece or nephew of" } });
  await tx.consentEvent.createMany({
    data: people.slice(0, 40).map((p, i) => ({ businessId, personId: p.id, purpose: from(["Sharing with partner agencies", "Case study"]), status: i % 6 ? "GIVEN" : "WITHDRAWN", recordedBy: "Hana Whitlock" })),
  });

  const handlers = [id.HELPLINE, id.HELPLINE, id.LEAD];
  await tx.interaction.createMany({
    data: Array.from({ length: 180 }, (_, i): Prisma.InteractionCreateManyInput => {
      const linked = i < 140 ? i % 64 : null;
      const c = linked === null ? null : cases[linked];
      return {
        businessId, submissionKey: randomUUID(), channel: from(CHANNELS), direction: i % 4 ? "INBOUND" : "OUTBOUND", withinRemit: i % 23 !== 0,
        outsideRemitReason: i % 23 ? null : "The person is under 60. Details of another service were given.",
        receivedAt: at(-Math.floor((i * 56) / 180), -(i % 7)), enquiryType: c ? "Abuse concern" : "General enquiry", domesticAbuse: c?.domesticAbuse ?? "UNKNOWN",
        anonymous: !c && i % 2 === 0, summary: c ? (i < 64 ? c.summary : "Follow-up contact. Situation reviewed and next step agreed.") : "Asked for general information about support available.",
        advice: "Explained the options and how to call back safely.", nation: c?.nation ?? from(PLACES)[0], caseId: c?.id, personId: linked === null ? null : victim(linked).id,
        handlerId: c?.ownerId && i % 2 ? c.ownerId : from(handlers),
      };
    }),
  });

  const inbox: [string, string, string, string, string, number, boolean][] = [
    ["Telephone", "Taylor Reed", "Worried about a relative's savings", "Taylor is concerned that money is missing from the account of an older relative, Alex Reed.", "RED", 0.4, false],
    ["Telephone", "Anonymous", "Where to find training materials", "Caller asked where to find training materials for a community group.", "GREEN", 0.9, false],
    ["Out-of-hours", "Night service", "Overnight handover", "Caller was safe at the end of the call. Daytime follow-up requested.", "RED", 9, true],
    ["Email", "Community nurse", "Possible neglect", "Nurse noticed missed medication on two visits.", "AMBER", 3, false],
    ["Chat", "Website visitor", "Asking about support", "Visitor asked whether support is available for a neighbour.", "AMBER", 2, false],
    ["SMS", "Known contact", "Request for a call back", "Asked for a call between 10:00 and 12:00.", "AMBER", 5, false],
    ["Letter", "Housing officer", "Tenancy concern", "Officer reports a relative has moved in and visitors are refused.", "AMBER", 26, false],
    ["Referral", "Northmoor Council", "Adult social care referral", "Council requests specialist advice about coercive control.", "RED", 6, false],
    ["Telephone", "Anonymous", "General question", "Asked about helpline opening hours.", "GREEN", 1.5, false],
    ["Chatbot", "Website visitor", "Knowledge bank question", "Asked how to report financial abuse.", "GREEN", 4, false],
    ["Email", "Charity partner", "Event invitation", "Invitation to speak at a community event.", "GREEN", 30, false],
    ["Telephone", "Concerned friend", "Change in behaviour", "A friend has become withdrawn since a relative moved in.", "AMBER", 7, false],
  ];
  await tx.inboxItem.createMany({
    data: inbox.map(([channel, sender, subject, summary, priority, hours, outOfHours], i) => ({
      businessId, externalKey: `sample-${i}`, channel, sender, subject, summary, priority, outOfHours, receivedAt: at(0, -hours),
      ...(i === 5 ? { status: "CLAIMED", claimedById: id.HELPLINE } : {}),
    })),
  });

  await tx.assessment.createMany({
    data: cases.flatMap((c, i) =>
      c.riskLevel ? [{
        businessId, caseId: c.id, assessorId: c.assessorId ?? id.FRONTLINE, version: 1, riskLevel: c.riskLevel, priority: c.priority, dashScore: 4 + pick(16),
        indicators: ["Isolation from friends or family", ...(i % 2 ? ["Financial control"] : []), ...(c.riskLevel === "HIGH" ? ["Threats made"] : [])],
        rationale: "Based on what the person shared and the pattern of recent contacts.", safetyPlan: "Agreed safe call times and an emergency contact.", reviewDate: at(i === 20 ? -3 : 14 + pick(30)),
        ...(c.stage === "REVIEW" ? { status: "SUBMITTED" } : { status: "APPROVED", reviewerId: id.LEAD, reviewedAt: at(-3) }),
      }] : []),
  });
  await tx.note.createMany({
    data: cases.slice(0, 46).flatMap((c, i) => c.ownerId ? [
      { businessId, caseId: c.id, authorId: c.ownerId, body: "Spoke at the agreed time. The person feels more confident about the next step.", createdAt: at(-4) },
      ...(i >= 18 && i < 25 ? [{ businessId, caseId: c.id, authorId: id.SPECIALIST, restricted: true, body: "Specialist safety discussion. Keep within the specialist team.", createdAt: at(-2) }] : []),
    ] : []),
  });

  const agencies = [
    ["Northmoor Adult Social Care", "Adult safeguarding", "England", "Northmoor"], ["Strathvale Support Partnership", "Adult safeguarding", "Scotland", "Strathvale"],
    ["Cwmdare Community Safety", "Domestic abuse", "Wales", "Cwmdare"], ["Lough Erin Advice Centre", "Legal and money advice", "Northern Ireland", "Lough Erin"],
    ["Eastmere Housing Help", "Housing", "England", "Eastmere"], ["Silverbridge Befriending", "Companionship", "England", "National"], ["Harbour Counselling", "Counselling", "Scotland", "National"],
  ].map(([name, service, nation, area], i) => ({
    id: randomUUID(), businessId, name, service, nation, area, hours: "Monday to Friday, 09:00 to 17:00", contact: `referrals${i + 1}@example.invalid`,
    eligibility: "Adults aged 60 and over", verifiedAt: at(i === 4 ? -400 : -30 - i * 9), active: i !== 6,
  }));
  await tx.agency.createMany({ data: agencies });
  const referral = (i: number, type: string, status: string, extra: Partial<Prisma.ReferralCreateManyInput> = {}): Prisma.ReferralCreateManyInput => ({
    businessId, caseId: cases[i].id, type, status, priority: cases[i].priority, reason: "Further support requested.", createdAt: cases[i].openedAt, dueAt: at(-2 + pick(10)), ...extra,
  });
  await tx.referral.createMany({
    data: [
      ...[31, 32, 33, 34, 35].map((i) => referral(i, "INTERNAL", "WAITING")), ...[36, 37, 38, 39].map((i) => referral(i, "INTERNAL", "ASSESSMENT")),
      ...[40, 41, 42].map((i) => referral(i, "INTERNAL", "REVIEW")), referral(19, "ADULT_SAFEGUARDING", "SENT", { agencyId: agencies[0].id, dueAt: at(-2) }),
      referral(20, "MARAC", "SENT", { agencyId: agencies[2].id }), referral(21, "OUTGOING", "ACKNOWLEDGED", { agencyId: agencies[3].id }), referral(26, "ADULT_SAFEGUARDING", "SENT", { agencyId: agencies[1].id }),
    ],
  });
  const TASKS: [string, string][] = [["Call back at the agreed time", "Callback"], ["Check progress of council referral", "Referral check"], ["Review safety plan", "Review"], ["Prepare assessment", "Assessment"]];
  await tx.task.createMany({
    data: Array.from({ length: 24 }, (_, i) => {
      const [title, type] = TASKS[i % 4];
      const caseIndex = 18 + (i % 13);
      return {
        businessId, title, type, caseId: cases[caseIndex].id, personId: victim(caseIndex).id, ownerId: i < 4 ? id.HELPLINE : i < 7 ? id.LEAD : cases[caseIndex].ownerId!,
        dueAt: onTheHour(at(-2 + Math.floor(i / 3), (i % 5) - 2)), priority: from(["RED", "AMBER", "GREEN"]), status: i > 20 ? "DONE" : "OPEN", resolution: i > 20 ? "Completed as planned" : null,
      };
    }),
  });
  await tx.outcome.createMany({
    data: cases.flatMap((c, i) => i < 18 || c.stage === "WAITING" || c.stage === "ASSESSMENT" || c.stage === "REVIEW" ? [] : [
      { businessId, caseId: c.id, phase: "INITIAL", safety: 1 + pick(2), confidence: 1 + pick(2), support: 1 + pick(3) },
      ...(["CLOSED", "CLOSURE_REQUESTED"].includes(c.stage) ? [{ businessId, caseId: c.id, phase: "FINAL", safety: 3 + pick(3), confidence: 3 + pick(3), support: 4 + pick(2) }] : []),
    ]),
  });

  const sessions = ["Recognising abuse in later life", "Safer conversations", "Financial abuse awareness", "Working with coercive control", "Safeguarding for volunteers", "Dementia and safeguarding"].map((title, i) => ({
    id: randomUUID(), businessId, title, trainer: i % 2 ? "Dr Imogen Falk" : "Rhys Tremlett", venue: i % 3 ? "Online" : "Millbrook Community Hall", startsAt: onTheHour(at(i * 9 - 6)), endsAt: onTheHour(at(i * 9 - 6, 3)), capacity: 24, pricePence: 2500,
  }));
  await tx.trainingSession.createMany({ data: sessions });
  const bookings = [["Northfield Learning Group", 1, 8], ["Millbrook Care Homes", 1, 6], ["Glenfarrow Volunteers", 0, 10], ["Eastmere Library Service", 2, 4], ["Cwmdare Carers Forum", 3, 24], ["Ashcombe Parish Network", 3, 5]].map(([organisation, session, seats], i) => ({
    id: randomUUID(), businessId, sessionId: sessions[session as number].id, reference: `BK-${new Date().getFullYear()}-${String(i + 1).padStart(4, "0")}`, organisation: organisation as string,
    contactName: `${FIRST[i + 3]} ${LAST[i + 2]}`, contactEmail: `bookings${i + 1}@example.invalid`, seats: seats as number, status: i === 5 ? "WAITLIST" : "CONFIRMED", attended: i === 2 ? 9 : null,
  }));
  await tx.booking.createMany({ data: bookings });
  await tx.counter.create({ data: { businessId, key: `BK-${new Date().getFullYear()}`, value: 6 } });
  const year = new Date().getFullYear();
  const agreements = [1, 2, 3, 4].map((b, i) => ({
    id: randomUUID(), businessId, reference: `AG-${year}-000${i + 1}`, bookingId: bookings[b].id, organisation: bookings[b].organisation, seats: bookings[b].seats, unitPence: 2500,
    deliverables: "One training session with handouts and attendance record", startsAt: at(-20), endsAt: at(40), status: "ACCEPTED", acceptedAt: at(-15),
  }));
  await tx.agreement.createMany({ data: agreements });
  const invoices = agreements.map((a, i) => ({
    id: randomUUID(), businessId, number: `INV-${year}-000${i + 1}`, agreementId: a.id, organisation: a.organisation, description: "Training places", quantity: a.seats, unitPence: 2500,
    status: i === 3 ? "DRAFT" : "ISSUED", issuedAt: i === 3 ? null : at(-40 + i * 12), dueAt: i === 3 ? null : at(-10 + i * 12),
  }));
  await tx.invoice.createMany({ data: invoices });
  await tx.payment.createMany({ data: [{ businessId, invoiceId: invoices[1].id, reference: "BACS-1042", amountPence: 25000 }, { businessId, invoiceId: invoices[2].id, reference: "BACS-1051", amountPence: 4000 }] });
  await tx.counter.createMany({ data: [{ businessId, key: `AG-${year}`, value: 4 }, { businessId, key: `INV-${year}`, value: 4 }, { businessId, key: `SAR-${year}`, value: 2 }] });

  const activities = [["Community awareness morning", "Outreach", 42, "Leaflet", 120], ["Library drop-in", "Drop-in", 17, "Poster", 12], ["Carers conference stand", "Conference", 85, "Leaflet", 260], ["Radio interview", "Media", 0, "Fact sheet", 0]] as const;
  for (const [i, [title, type, attendees, resource, change]] of activities.entries()) {
    const [nation, location] = PLACES[i];
    const activityId = randomUUID();
    await tx.activity.create({ data: { id: activityId, businessId, title, type, nation, location, attendees, startsAt: onTheHour(at(-25 + i * 12)) } });
    if (change) await tx.resourceEntry.create({ data: { businessId, activityId, resource, change, reason: "Handed out at the event" } });
  }
  await tx.formField.create({ data: { businessId, entity: "INTERACTION", key: "heard_about_us", label: "How did they hear about us?", type: "SELECT", options: ["Friend or family", "GP or nurse", "Website", "Media"], status: "PUBLISHED" } });
  await tx.connectorRun.createMany({ data: [{ businessId, connector: "Circle Cloud", status: "SUCCESS", events: 3, detail: "3 sample calls received" }, { businessId, connector: "Eventbrite", status: "FAILED", events: 0, detail: "Sample timeout. Safe to retry." }] });
  await tx.governanceRequest.createMany({ data: [
    { businessId, reference: `SAR-${year}-0001`, type: "Copy of personal data", status: "IDENTITY", dueAt: at(18), ownerId: id.LEAD },
    { businessId, reference: `SAR-${year}-0002`, type: "Correction of details", dueAt: at(25) },
  ] });
  await tx.retentionRule.createMany({ data: [["Closed cases", 84], ["Helpline enquiries", 36], ["Training records", 72]].map(([category, months], i) => ({ businessId, category: category as string, months: months as number, hold: i === 0, holdReason: i === 0 ? "Under review by the trustees" : null })) });
}
