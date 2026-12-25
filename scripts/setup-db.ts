import { existsSync } from "node:fs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

if (existsSync(".env")) process.loadEnvFile(".env");

/** Uses the table owner, which is the only account allowed to manage the super admin. */
export function setupDb() {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_MIGRATION_URL, options: "-c TimeZone=UTC" }) });
}
