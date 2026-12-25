import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import pg from "pg";

if (existsSync(".env")) process.loadEnvFile(".env");

function testUrl(name: "TEST_DATABASE_URL" | "TEST_DATABASE_MIGRATION_URL") {
  const url = process.env[name];
  if (!url || !new URL(url).pathname.endsWith("_test")) throw new Error(`${name} must point to a database ending in _test`);
  return url;
}

export const appUrl = testUrl("TEST_DATABASE_URL");
export const ownerUrl = testUrl("TEST_DATABASE_MIGRATION_URL");

export async function ownerQuery(sql: string, values: unknown[] = []) {
  const client = new pg.Client({ connectionString: ownerUrl });
  await client.connect();
  try {
    return await client.query(sql, values);
  } finally {
    await client.end();
  }
}

export async function resetTestDatabase() {
  await ownerQuery("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
  const result = spawnSync("npx", ["prisma", "migrate", "deploy"], {
    env: { ...process.env, DATABASE_MIGRATION_URL: ownerUrl },
    encoding: "utf8",
    shell: process.platform === "win32",
  });
  if (result.status !== 0) throw new Error(result.stdout + result.stderr);
}
