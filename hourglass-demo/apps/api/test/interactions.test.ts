import { describe, it, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { prisma } from "../src/core/prisma.js";
import { createTestStaff, loginAs } from "./helpers.js";

const baseSubmitBody = {
  channel: "PHONE" as const,
  direction: "INBOUND" as const,
  receivedAt: new Date().toISOString(),
  withinRemit: true,
  enquiryType: "GENERAL" as const,
  domesticAbuse: "UNKNOWN" as const,
  anonymous: true,
  summary: "Caller asked where to find training materials.",
  advice: "Explained the fictional training information page.",
  disposition: "INTERACTION_ONLY" as const,
  personId: null,
  caseId: null,
  caseworkRequired: false,
  adultSafeguardingReferral: false,
};

async function createDraft(agent: Awaited<ReturnType<typeof loginAs>>["agent"], csrfToken: string) {
  const res = await agent.post("/api/interaction-drafts").set("x-csrf-token", csrfToken).send({});
  expect(res.status).toBe(201);
  return res.body.data as { id: string; version: number };
}

describe("advice-only interaction (page 04)", () => {
  it("saves without creating a case or person, and duplicate submit (same idempotency key) does not double-count", async () => {
    const h = await createTestStaff("H");
    const { agent, csrfToken } = await loginAs(h.email, h.password);
    const draft = await createDraft(agent, csrfToken);

    const idempotencyKey = randomUUID();
    const submit = () =>
      agent
        .post(`/api/interaction-drafts/${draft.id}/submit`)
        .set("x-csrf-token", csrfToken)
        .set("Idempotency-Key", idempotencyKey)
        .send({ ...baseSubmitBody, expectedVersion: draft.version });

    const before = await prisma.interaction.count();
    const first = await submit();
    expect(first.status).toBe(201);
    expect(first.body.data.caseId).toBeNull();

    const second = await submit();
    expect(second.status).toBe(200);
    expect(second.body.data.interactionId).toBe(first.body.data.interactionId);

    const after = await prisma.interaction.count();
    expect(after).toBe(before + 1);
  });

  it("rejects a submit with a stale expectedVersion", async () => {
    const h = await createTestStaff("H");
    const { agent, csrfToken } = await loginAs(h.email, h.password);
    const draft = await createDraft(agent, csrfToken);

    const res = await agent
      .post(`/api/interaction-drafts/${draft.id}/submit`)
      .set("x-csrf-token", csrfToken)
      .send({ ...baseSubmitBody, expectedVersion: draft.version + 1 });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("STALE_VERSION");
  });

  it("LINK/CREATE are validated but explicitly not implemented yet in this build", async () => {
    const h = await createTestStaff("H");
    const { agent, csrfToken } = await loginAs(h.email, h.password);
    const draft = await createDraft(agent, csrfToken);
    const otherCase = await prisma.caseRecord.create({
      data: { tenantId: "test-tenant", reference: `HG-TEST-${randomUUID().slice(0, 8)}`, teamId: h.team.id, stage: "OPEN" },
    });

    const res = await agent
      .post(`/api/interaction-drafts/${draft.id}/submit`)
      .set("x-csrf-token", csrfToken)
      .send({ ...baseSubmitBody, disposition: "LINK", caseId: otherCase.id, expectedVersion: draft.version });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("NOT_YET_IMPLEMENTED");
  });

  it("denies page 04 to a reporting manager (M)", async () => {
    const m = await createTestStaff("M");
    const { agent, csrfToken } = await loginAs(m.email, m.password);
    const res = await agent.post("/api/interaction-drafts").set("x-csrf-token", csrfToken).send({});
    expect(res.status).toBe(403);
  });
});

describe("inbox claim (page 03)", () => {
  it("only one of two concurrent claims on the same item succeeds", async () => {
    const h = await createTestStaff("H");
    const item = await prisma.inboxItem.create({
      data: {
        tenantId: "test-tenant",
        teamId: h.team.id,
        providerEventKey: `test:${randomUUID()}`,
        channel: "PHONE",
        direction: "INBOUND",
        receivedAt: new Date(),
        summary: "Test inbound call",
        status: "NEW",
      },
    });
    const { agent, csrfToken } = await loginAs(h.email, h.password);

    const [first, second] = await Promise.all([
      agent.post(`/api/inbox/${item.id}/claim`).set("x-csrf-token", csrfToken),
      agent.post(`/api/inbox/${item.id}/claim`).set("x-csrf-token", csrfToken),
    ]);
    const statuses = [first.status, second.status].sort();
    expect(statuses).toEqual([200, 409]);
  });
});
