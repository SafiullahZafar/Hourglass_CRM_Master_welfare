#!/usr/bin/env node
// Rebuilds ONLY synthetic demo records. Refuses to run without --confirm, without the
// demo flag, or against anything that doesn't look like the local demo database.
import { existsSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const apiDir = path.join(root, "apps", "api");
const envPath = path.join(root, ".env");

if (!process.argv.includes("--confirm")) {
  console.error("[demo:reset] Refused: pass --confirm to acknowledge this rebuilds demo data.");
  process.exit(1);
}

if (!existsSync(envPath)) {
  console.error("[demo:reset] Refused: no .env found. Run `npm run demo:setup` first.");
  process.exit(1);
}

const env = readFileSync(envPath, "utf8");
const demoMode = /DEMO_MODE=true/.test(env);
const dbUrlMatch = env.match(/DATABASE_URL="?([^"\n]+)"?/);
const dbUrl = dbUrlMatch ? dbUrlMatch[1] : "";
const looksLocal = dbUrl.includes("file:") || dbUrl.includes("127.0.0.1") || dbUrl.includes("localhost");

if (!demoMode) {
  console.error("[demo:reset] Refused: DEMO_MODE is not true.");
  process.exit(1);
}
if (!looksLocal) {
  console.error("[demo:reset] Refused: DATABASE_URL does not look like a local demo database.");
  process.exit(1);
}

function run(cmd, args, cwd) {
  const result = spawnSync(cmd, args, { cwd, stdio: "inherit", shell: process.platform === "win32" });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

console.log("[demo:reset] Resetting local demo database and reseeding...");
run("npx", ["prisma", "migrate", "reset", "--force", "--skip-generate", "--schema", "prisma/schema.prisma"], apiDir);
run("npx", ["tsx", "prisma/seed.ts"], apiDir);
console.log("[demo:reset] Done. All prior sessions are now invalid (sessions table was rebuilt).");
