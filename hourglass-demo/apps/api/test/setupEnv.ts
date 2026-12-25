// Runs before each test file's imports resolve, so the Prisma client singleton
// is constructed against the disposable test database, not the demo one.
// Resolved by Prisma against apps/api/prisma/ (the schema's directory), giving
// apps/api/prisma/test.db -- a disposable database separate from dev.db.
process.env.DATABASE_URL = "file:./test.db";
process.env.DEMO_MODE = "true";
process.env.TENANT_ID = "test-tenant";
process.env.WEB_PORT = "5173";
