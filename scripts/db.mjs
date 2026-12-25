// Runs a private PostgreSQL for this project in .local-db/. Never touches other PostgreSQL servers.
import { spawnSync } from "node:child_process";
import { existsSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import pg from "pg";

if (existsSync(".env")) process.loadEnvFile(".env");

const dataDir = path.resolve(".local-db", "data");
const logFile = path.resolve(".local-db", "postgres.log");
const exe = process.platform === "win32" ? ".exe" : "";

function findBin() {
  const candidates = [process.env.PG_BIN];
  if (process.platform === "win32") {
    const query = "(Get-CimInstance Win32_Service -Filter \"Name LIKE 'postgresql%'\").PathName";
    const out = spawnSync("powershell", ["-NoProfile", "-Command", query], { encoding: "utf8" }).stdout ?? "";
    for (const match of out.matchAll(/"([^"]+)[\\/]pg_ctl\.exe"/g)) candidates.push(match[1]);
  }
  candidates.push(...(process.env.PATH ?? "").split(path.delimiter));
  const found = candidates.find((dir) => dir && existsSync(path.join(dir, `initdb${exe}`)));
  if (!found) throw new Error("PostgreSQL programs not found. Install PostgreSQL or set PG_BIN in .env.");
  return found;
}

function run(bin, name, args, stdio = "inherit") {
  const result = spawnSync(path.join(bin, name + exe), args, { stdio });
  if (result.error) throw result.error;
  return result.status;
}

async function start() {
  const owner = new URL(process.env.DATABASE_MIGRATION_URL);
  const app = new URL(process.env.DATABASE_URL);
  const bin = findBin();

  if (!existsSync(path.join(dataDir, "PG_VERSION"))) {
    console.log("[db] Creating the private database in .local-db/");
    const pwFile = path.resolve(".local-db-pw.tmp");
    writeFileSync(pwFile, decodeURIComponent(owner.password), { mode: 0o600 });
    try {
      const status = run(bin, "initdb", [
        "-D", dataDir, "-U", owner.username, `--pwfile=${pwFile}`,
        "--auth=scram-sha-256", "--encoding=UTF8", "--locale=C",
      ], ["ignore", "ignore", "inherit"]);
      if (status !== 0) throw new Error("initdb failed");
    } finally {
      rmSync(pwFile, { force: true });
    }
  }

  if (run(bin, "pg_ctl", ["status", "-D", dataDir], "ignore") !== 0) {
    const options = `-p ${owner.port} -c listen_addresses=127.0.0.1`;
    // stdio must be ignored: the server inherits it and would keep this script open.
    if (run(bin, "pg_ctl", ["start", "-w", "-D", dataDir, "-l", logFile, "-o", options], "ignore") !== 0) {
      throw new Error(`PostgreSQL did not start. See ${logFile}`);
    }
  }

  const admin = new URL(owner);
  admin.pathname = "/postgres";
  const client = new pg.Client({ connectionString: admin.href });
  await client.connect();
  try {
    const role = client.escapeIdentifier(app.username);
    const password = client.escapeLiteral(decodeURIComponent(app.password));
    const exists = await client.query("SELECT 1 FROM pg_roles WHERE rolname = $1", [app.username]);
    await client.query(`${exists.rowCount ? "ALTER" : "CREATE"} ROLE ${role} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS PASSWORD ${password}`);
    for (const url of [owner.href, process.env.TEST_DATABASE_MIGRATION_URL]) {
      const name = new URL(url).pathname.slice(1);
      const found = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [name]);
      if (!found.rowCount) await client.query(`CREATE DATABASE ${client.escapeIdentifier(name)}`);
    }
  } finally {
    await client.end();
  }
  console.log(`[db] Ready on 127.0.0.1:${owner.port}`);
}

const command = process.argv[2];
if (process.env.LOCAL_DB !== "true") {
  console.log("[db] LOCAL_DB is not true, so the database is managed elsewhere.");
} else if (command === "start") {
  await start();
} else if (command === "stop") {
  run(findBin(), "pg_ctl", ["stop", "-m", "fast", "-D", dataDir]);
} else {
  console.error("Usage: node scripts/db.mjs start|stop");
  process.exit(1);
}
