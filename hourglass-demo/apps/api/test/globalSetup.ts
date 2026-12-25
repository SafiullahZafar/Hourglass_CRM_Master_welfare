// Runs once before the whole Vitest run: builds a disposable SQLite test database,
// separate from the demo database, per the spec's "tests use a separate disposable database".
import { existsSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const apiDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
// Prisma resolves a relative sqlite "file:" URL against the schema file's own
// directory (apps/api/prisma/), not the process cwd.
const testDbFile = path.join(apiDir, "prisma", "test.db");

export default function globalSetup(): void {
  if (existsSync(testDbFile)) rmSync(testDbFile);

  const env = { ...process.env, DATABASE_URL: "file:./test.db" };
  const result = spawnSync("npx", ["prisma", "db", "push", "--accept-data-loss", "--skip-generate", "--schema", "prisma/schema.prisma"], {
    cwd: apiDir,
    env,
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  if (result.status !== 0) {
    throw new Error("[test globalSetup] prisma db push failed for the test database");
  }
}
