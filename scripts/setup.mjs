// First-time setup. Safe to run again: it never replaces an existing .env or data.
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

if (!existsSync(".env")) {
  const secret = () => randomBytes(24).toString("base64url");
  const [app, owner, admin, hourglass] = [secret(), secret(), secret(), secret()];
  const env = readFileSync(".env.example", "utf8")
    .replaceAll("hourglass_app:CHANGE_ME", `hourglass_app:${app}`)
    .replaceAll("hourglass_owner:CHANGE_ME", `hourglass_owner:${owner}`)
    .replace('SUPER_ADMIN_PASSWORD="CHANGE_ME"', `SUPER_ADMIN_PASSWORD="${admin}"`)
    .replace('HOURGLASS_OWNER_TEMP_PASSWORD="CHANGE_ME"', `HOURGLASS_OWNER_TEMP_PASSWORD="${hourglass}"`);
  writeFileSync(".env", env, { mode: 0o600 });
  console.log("[setup] Created .env with random passwords.");
}

for (const step of ["db:start", "db:generate", "db:migrate", "setup:admin", "setup:hourglass"]) {
  const result = spawnSync("npm", ["run", "--silent", step], { stdio: "inherit", shell: process.platform === "win32" });
  if (result.status !== 0) process.exit(result.status ?? 1);
}
console.log("[setup] Done. Run `npm run dev`. The super admin email and password are in .env.");
