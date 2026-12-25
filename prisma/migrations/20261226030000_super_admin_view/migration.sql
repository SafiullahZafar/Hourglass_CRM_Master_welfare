-- The business (and role) a super admin has open. A null role means the owner's view.
ALTER TABLE "Session" ADD COLUMN "viewBusinessId" UUID, ADD COLUMN "viewRoleId" UUID;
CREATE INDEX "Session_viewBusinessId_idx" ON "Session"("viewBusinessId");
ALTER TABLE "Session" ADD CONSTRAINT "Session_viewBusinessId_fkey" FOREIGN KEY ("viewBusinessId") REFERENCES "Business"("id") ON DELETE SET NULL ON UPDATE CASCADE;
