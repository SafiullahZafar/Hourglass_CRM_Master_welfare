import path from "node:path";
import { defineConfig } from "vitest/config";
import { appUrl } from "./tests/support/test-db";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve("src"),
      // This package only marks files as server code for Next.js and throws elsewhere.
      "server-only": path.resolve("tests/support/empty.ts"),
    },
  },
  test: {
    include: ["tests/integration/**/*.test.ts"],
    globalSetup: "tests/support/vitest-setup.ts",
    fileParallelism: false,
    testTimeout: 20_000,
    env: { DATABASE_URL: appUrl, APP_URL: "http://localhost:3217", SUPER_ADMIN_REDIRECT: "/super-admin", DEMO_LIMIT_PER_IP: "3" },
  },
});
