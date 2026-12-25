import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createApp } from "./app.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const envPath = path.join(here, "..", ".env");
if (existsSync(envPath)) {
  // Node 20.6+/22 built-in loader -- no extra dependency needed.
  process.loadEnvFile(envPath);
}

const port = Number(process.env.PORT ?? 4000);
const app = createApp();

app.listen(port, "127.0.0.1", () => {
  // eslint-disable-next-line no-console
  console.log(`[api] Listening on http://127.0.0.1:${port} (db backend: ${process.env.DEMO_DB_BACKEND ?? "unknown"})`);
});
