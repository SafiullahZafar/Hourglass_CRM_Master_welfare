import { randomUUID } from "node:crypto";
import request from "supertest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/core/prisma.js";
import { hashPassword } from "../src/core/auth.js";
import type { RoleCode } from "@hourglass/contracts";

export const app = createApp();

export async function createTestStaff(roleCode: RoleCode, teamName?: string) {
  const team = await prisma.team.create({ data: { name: teamName ?? `Team-${randomUUID()}` } });
  const email = `${roleCode.toLowerCase()}-${randomUUID()}@demo.invalid`;
  const staff = await prisma.staff.create({
    data: {
      tenantId: "test-tenant",
      email,
      displayName: `Test ${roleCode}`,
      roleCode,
      teamId: team.id,
      passwordHash: hashPassword("TestPass!123"),
    },
  });
  return { staff, team, email, password: "TestPass!123" };
}

export interface AuthedAgent {
  agent: ReturnType<typeof request.agent>;
  csrfToken: string;
}

export async function loginAs(email: string, password: string): Promise<AuthedAgent> {
  const agent = request.agent(app);
  const res = await agent.post("/api/auth/login").send({ email, password });
  if (res.status !== 200) {
    throw new Error(`Login failed for ${email}: ${res.status} ${JSON.stringify(res.body)}`);
  }
  const setCookie = res.headers["set-cookie"] as unknown as string[];
  const csrfCookie = setCookie.find((c) => c.startsWith("hg_csrf="));
  const csrfToken = csrfCookie ? csrfCookie.split(";")[0].split("=")[1] : "";
  return { agent, csrfToken };
}
