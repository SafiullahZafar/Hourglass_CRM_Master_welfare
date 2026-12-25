import { randomUUID } from "node:crypto";
import { hashPassword } from "@/server/auth/password";
import { withSystem } from "@/server/db";

export const PASSWORD = "correct horse battery";
export const request = { ip: "203.0.113.7", userAgent: "vitest" };

export async function createBusiness(name = `Business ${randomUUID()}`) {
  const passwordHash = await hashPassword(PASSWORD);
  const email = `owner-${randomUUID()}@example.invalid`;
  const business = await withSystem((tx) =>
    tx.business.create({
      data: { name, users: { create: { type: "OWNER", name: "Owner", email, passwordHash, mustChangePassword: false } } },
      include: { users: true },
    }),
  );
  return { id: business.id, owner: business.users[0], email };
}
