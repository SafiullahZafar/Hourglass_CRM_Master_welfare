-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "BusinessKind" AS ENUM ('REAL', 'DEMO');

-- CreateEnum
CREATE TYPE "AccountStatus" AS ENUM ('ACTIVE', 'BLOCKED');

-- CreateEnum
CREATE TYPE "UserType" AS ENUM ('SUPER_ADMIN', 'OWNER', 'EMPLOYEE');

-- CreateEnum
CREATE TYPE "AuditResult" AS ENUM ('SUCCESS', 'DENIED');

-- CreateTable
CREATE TABLE "Business" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "kind" "BusinessKind" NOT NULL DEFAULT 'REAL',
    "status" "AccountStatus" NOT NULL DEFAULT 'ACTIVE',
    "expiresAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Business_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "businessId" UUID,
    "type" "UserType" NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "mustChangePassword" BOOLEAN NOT NULL DEFAULT true,
    "status" "AccountStatus" NOT NULL DEFAULT 'ACTIVE',
    "lastLoginAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tokenHash" TEXT NOT NULL,
    "userId" UUID NOT NULL,
    "ip" TEXT NOT NULL,
    "userAgent" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "businessId" UUID,
    "userId" UUID,
    "action" TEXT NOT NULL,
    "targetType" TEXT,
    "targetId" TEXT,
    "result" "AuditResult" NOT NULL,
    "ip" TEXT NOT NULL,
    "userAgent" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RateLimit" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "RateLimit_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "User_businessId_idx" ON "User"("businessId");

-- CreateIndex
CREATE UNIQUE INDEX "Session_tokenHash_key" ON "Session"("tokenHash");

-- CreateIndex
CREATE INDEX "Session_userId_idx" ON "Session"("userId");

-- CreateIndex
CREATE INDEX "Session_expiresAt_idx" ON "Session"("expiresAt");

-- CreateIndex
CREATE INDEX "AuditLog_businessId_createdAt_idx" ON "AuditLog"("businessId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

-- CreateIndex
CREATE INDEX "RateLimit_expiresAt_idx" ON "RateLimit"("expiresAt");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Rules the app code cannot bypass
ALTER TABLE "User" ADD CONSTRAINT "User_email_lowercase" CHECK ("email" = lower("email"));
ALTER TABLE "User" ADD CONSTRAINT "User_business_matches_type" CHECK (("type" = 'SUPER_ADMIN') = ("businessId" IS NULL));
CREATE UNIQUE INDEX "User_single_super_admin" ON "User" ("type") WHERE "type" = 'SUPER_ADMIN';
ALTER TABLE "Business" ADD CONSTRAINT "Business_demo_expires" CHECK (("kind" = 'DEMO') = ("expiresAt" IS NOT NULL));

-- On a server, give this role a password before starting the app.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'hourglass_app') THEN
    CREATE ROLE hourglass_app NOLOGIN NOSUPERUSER NOBYPASSRLS;
  END IF;
END $$;

GRANT USAGE ON SCHEMA public TO hourglass_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON "Business", "User", "Session", "RateLimit" TO hourglass_app;
GRANT SELECT, INSERT ON "AuditLog" TO hourglass_app;

-- Only the setup script (table owner) may create, promote or move the super admin.
CREATE FUNCTION protect_super_admin() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF current_user = 'hourglass_app' THEN
    IF TG_OP = 'DELETE' THEN
      IF OLD."type" = 'SUPER_ADMIN' THEN RAISE EXCEPTION 'super admin is managed by setup only'; END IF;
      RETURN OLD;
    END IF;
    IF NEW."type" = 'SUPER_ADMIN' AND (TG_OP = 'INSERT' OR OLD."type" <> 'SUPER_ADMIN') THEN
      RAISE EXCEPTION 'super admin is managed by setup only';
    END IF;
    IF TG_OP = 'UPDATE' AND OLD."type" = 'SUPER_ADMIN' AND NEW."type" <> 'SUPER_ADMIN' THEN
      RAISE EXCEPTION 'super admin is managed by setup only';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "User_protect_super_admin" BEFORE INSERT OR UPDATE OR DELETE ON "User"
  FOR EACH ROW EXECUTE FUNCTION protect_super_admin();

-- Row-level security. With no scope set, the app sees nothing.
CREATE FUNCTION scope_is_system() RETURNS boolean LANGUAGE sql STABLE AS
  $$ SELECT coalesce(current_setting('app.system', true), '') = 'on' $$;
CREATE FUNCTION scope_business_id() RETURNS uuid LANGUAGE sql STABLE AS
  $$ SELECT nullif(current_setting('app.business_id', true), '')::uuid $$;

ALTER TABLE "Business" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "User" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Session" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AuditLog" ENABLE ROW LEVEL SECURITY;

CREATE POLICY system_all ON "Business" TO hourglass_app USING (scope_is_system()) WITH CHECK (scope_is_system());
CREATE POLICY own_business_read ON "Business" FOR SELECT TO hourglass_app USING ("id" = scope_business_id());
CREATE POLICY scoped ON "User" TO hourglass_app
  USING (scope_is_system() OR "businessId" = scope_business_id())
  WITH CHECK (scope_is_system() OR "businessId" = scope_business_id());
CREATE POLICY system_all ON "Session" TO hourglass_app USING (scope_is_system()) WITH CHECK (scope_is_system());
CREATE POLICY scoped ON "AuditLog" TO hourglass_app
  USING (scope_is_system() OR "businessId" = scope_business_id())
  WITH CHECK (scope_is_system() OR "businessId" = scope_business_id());
