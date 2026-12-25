// Creates the Hourglass business and its first owner once. Does nothing if any real business exists.
import { z } from "zod";
import { hashPassword, newPasswordSchema } from "../src/server/auth/password";
import { setupDb } from "./setup-db";

const db = setupDb();

async function main() {
  if (await db.business.count({ where: { kind: "REAL" } })) {
    console.log("[setup:hourglass] A business already exists. Nothing changed.");
    return;
  }
  const { HOURGLASS_OWNER_EMAIL: email, HOURGLASS_OWNER_TEMP_PASSWORD: password } = z
    .object({ HOURGLASS_OWNER_EMAIL: z.string().trim().toLowerCase().pipe(z.email()), HOURGLASS_OWNER_TEMP_PASSWORD: newPasswordSchema })
    .parse(process.env);
  await db.business.create({
    data: {
      name: "Hourglass",
      users: { create: { type: "OWNER", name: "Hourglass owner", email, passwordHash: await hashPassword(password) } },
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
