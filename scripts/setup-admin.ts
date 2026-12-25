// Creates or updates the single super admin from .env.
import { z } from "zod";
import { checkPassword, hashPassword, newPasswordSchema } from "../src/server/auth/password";
import { setupDb } from "./setup-db";

const db = setupDb();

async function main() {
  const { SUPER_ADMIN_EMAIL: email, SUPER_ADMIN_PASSWORD: password } = z
    .object({ SUPER_ADMIN_EMAIL: z.string().trim().toLowerCase().pipe(z.email()), SUPER_ADMIN_PASSWORD: newPasswordSchema })
    .parse(process.env);

  const existing = await db.user.findFirst({ where: { type: "SUPER_ADMIN" } });
  if (existing && existing.email === email && (await checkPassword(password, existing.passwordHash))) {
    console.log("[setup:admin] Super admin is already up to date.");
    return;
  }
  const passwordHash = await hashPassword(password);
  if (existing) {
    await db.$transaction([
      db.user.update({ where: { id: existing.id }, data: { email, passwordHash, status: "ACTIVE" } }),
      db.session.deleteMany({ where: { userId: existing.id } }),
    ]);
  } else {
    await db.user.create({
      data: { type: "SUPER_ADMIN", name: "Super admin", email, passwordHash, mustChangePassword: false },
    });
  }
  console.log(`[setup:admin] Super admin ${existing ? "updated" : "created"}.`);
}

main()
  .catch((error) => {
    console.error("[setup:admin]", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
