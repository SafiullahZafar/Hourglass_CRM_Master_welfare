#!/usr/bin/env node
// Prepares the local demo environment. Safe to re-run; never touches a non-demo database.
import { existsSync, copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const apiDir = path.join(root, "apps", "api");
const envPath = path.join(root, ".env");
const envExamplePath = path.join(root, ".env.example");

function log(msg) {
  console.log(`[demo:setup] ${msg}`);
}

const [major] = process.versions.node.split(".").map(Number);
if (major < 18) {
  console.error(`[demo:setup] Node 18+ is required. Detected ${process.version}.`);
  process.exit(1);
}

if (!existsSync(envPath)) {
  copyFileSync(envExamplePath, envPath);
  log("Created .env from .env.example");
}

let envContent = readFileSync(envPath, "utf8");
if (/SESSION_SECRET=replace-me-with-generated-secret/.test(envContent)) {
  const secret = randomBytes(32).toString("hex");
  envContent = envContent.replace(
    "SESSION_SECRET=replace-me-with-generated-secret",
    `SESSION_SECRET=${secret}`
  );
  writeFileSync(envPath, envContent, "utf8");
  log("Generated a fresh local SESSION_SECRET");
}

// Mirror the root .env into apps/api/.env so Prisma CLI (run from apps/api) sees it too.
copyFileSync(envPath, path.join(apiDir, ".env"));

const backendMatch = envContent.match(/DEMO_DB_BACKEND=(\S+)/);
const backend = backendMatch ? backendMatch[1] : "sqlite-local-fixture";
log(`Database backend: ${backend}`);

if (backend === "postgres") {
  log("Postgres backend selected. This demo environment does not auto-start Docker;");
  log("ensure compose.yaml is already running and DATABASE_URL is reachable.");
} else {
  log("Using the local SQLite fixture adapter (labelled DEMO_DB_BACKEND=sqlite-local-fixture).");
  log("Schema and API shapes are written to be Postgres-portable; see docs/build-status.md.");
}

function run(cmd, args, cwd) {
  const result = spawnSync(cmd, args, { cwd, stdio: "inherit", shell: process.platform === "win32" });
  if (result.status !== 0) {
    console.error(`[demo:setup] Command failed: ${cmd} ${args.join(" ")}`);
    process.exit(result.status ?? 1);
  }
}

log("Building shared contracts package...");
run("npm", ["run", "build", "--workspace", "packages/contracts"], root);

log("Generating Prisma client...");
run("npx", ["prisma", "generate", "--schema", "prisma/schema.prisma"], apiDir);

log("Applying migrations...");
run("npx", ["prisma", "migrate", "deploy", "--schema", "prisma/schema.prisma"], apiDir);

log("Seeding demo data only if the database is empty...");
run("npx", ["tsx", "prisma/seed.ts"], apiDir);

log("Demo setup complete. Run `npm run dev` next.");
