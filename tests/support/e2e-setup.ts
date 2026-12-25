import { hashPassword } from "../../src/server/auth/password";
import { ownerQuery, resetTestDatabase } from "./test-db";

export const E2E_PASSWORD = "browser test password";

export default async function setup() {
  await resetTestDatabase();
  const hash = await hashPassword(E2E_PASSWORD);
  await ownerQuery(
    `INSERT INTO "User" ("type", "name", "email", "passwordHash", "mustChangePassword", "updatedAt")
     VALUES ('SUPER_ADMIN', 'Super admin', 'super@example.invalid', $1, false, now())`, [hash]);
  for (const project of ["desktop", "phone"]) {
    const { rows } = await ownerQuery(`INSERT INTO "Business" ("name", "updatedAt") VALUES ($1, now()) RETURNING "id"`, [`Hourglass ${project}`]);
    await ownerQuery(
      `INSERT INTO "User" ("businessId", "type", "name", "email", "passwordHash", "updatedAt")
       VALUES ($1, 'OWNER', 'Test owner', $2, $3, now())`, [rows[0].id, `owner-${project}@example.invalid`, hash]);
  }
}
