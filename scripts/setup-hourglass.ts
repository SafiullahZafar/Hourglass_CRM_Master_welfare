// Creates the Hourglass business, its first owner and the seven starting roles.
import { z } from "zod";
import { hashPassword, newPasswordSchema } from "../src/server/auth/password";
import { ROLE_TEMPLATES } from "../src/lib/permissions";
import { setupDb } from "./setup-db";

const db = setupDb();

const roles = ROLE_TEMPLATES.map(({ code, name, description, permissions }) => ({ code, name, description, permissions }));

async function main() {
  if (await db.business.count({ where: { kind: "REAL" } })) {
    const missing = await db.business.findMany({ where: { kind: "REAL", roles: { none: {} } } });
    for (const { id } of missing) await db.role.createMany({ data: roles.map((r) => ({ ...r, businessId: id })) });
    console.log(`[setup:hourglass] Business already exists. ${missing.length ? "Starting roles added." : "Nothing changed."}`);
    return;
  }
  const { HOURGLASS_OWNER_EMAIL: email, HOURGLASS_OWNER_TEMP_PASSWORD: password } = z
    .object({ HOURGLASS_OWNER_EMAIL: z.string().trim().toLowerCase().pipe(z.email()), HOURGLASS_OWNER_TEMP_PASSWORD: newPasswordSchema })
    .parse(process.env);
  await db.business.create({
    data: {
      name: "Hourglass",
      users: { create: { type: "OWNER", name: "Hourglass owner", email, passwordHash: await hashPassword(password) } },
      roles: { create: roles },
    },
  });
  console.log("[setup:hourglass] Hourglass and its owner created.");
}

main()
  .catch((error) => {
    console.error("[setup:hourglass]", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
