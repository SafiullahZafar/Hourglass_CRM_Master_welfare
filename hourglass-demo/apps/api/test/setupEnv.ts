// Runs before each test file's imports resolve, so the Prisma client singleton
// is constructed against the disposable test database, not the demo one.
process.env.DATABASE_URL = "file:./prisma/test.db";
process.env.DEMO_MODE = "true";
process.env.TENANT_ID = "test-tenant";
process.env.WEB_PORT = "5173";
