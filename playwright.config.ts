import { defineConfig, devices } from "@playwright/test";
import { appUrl } from "./tests/support/test-db";

export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/support/e2e-setup.ts",
  workers: 1,
  use: { baseURL: "http://localhost:3217" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: "npx next start -p 3217",
    url: "http://localhost:3217/login",
    reuseExistingServer: false,
    env: { DATABASE_URL: appUrl, APP_URL: "http://localhost:3217", SUPER_ADMIN_REDIRECT: "/super-admin", DEMO_LIMIT_PER_IP: "50" },
  },
});
