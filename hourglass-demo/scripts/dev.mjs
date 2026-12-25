#!/usr/bin/env node
// Starts api (127.0.0.1:4000) and web (127.0.0.1:5173) together, cross-platform.
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const isWin = process.platform === "win32";

function spawnWorkspace(name, scriptArgs) {
  const child = spawn("npm", ["run", "dev", "--workspace", name], {
    cwd: root,
    stdio: "inherit",
    shell: isWin,
  });
  child.on("exit", (code) => {
    console.log(`[dev] ${name} exited with code ${code}`);
  });
  return child;
}

console.log("[dev] Building shared contracts package...");
const buildContracts = spawn("npm", ["run", "build", "--workspace", "packages/contracts"], { cwd: root, stdio: "inherit", shell: isWin });
await new Promise((resolve, reject) => {
  buildContracts.on("exit", (code) => (code === 0 ? resolve(null) : reject(new Error(`contracts build failed (${code})`))));
});

console.log("[dev] Starting apps/api on 127.0.0.1:4000 and apps/web on 127.0.0.1:5173");
const api = spawnWorkspace("apps/api");
const web = spawnWorkspace("apps/web");

function shutdown() {
  api.kill();
  web.kill();
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
