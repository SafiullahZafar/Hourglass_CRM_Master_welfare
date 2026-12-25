-- AlterTable
ALTER TABLE "Business" ADD COLUMN     "demoNumber" INTEGER,
ADD COLUMN     "demoTokenHash" TEXT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "capacity" INTEGER NOT NULL DEFAULT 18,
ADD COLUMN     "roleId" UUID;

-- CreateTable
CREATE TABLE "Counter" (
    "businessId" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "value" INTEGER NOT NULL,

    CONSTRAINT "Counter_pkey" PRIMARY KEY ("businessId","key")
);

-- CreateTable
CREATE TABLE "Role" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "businessId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT,
    "description" TEXT NOT NULL DEFAULT '',
    "permissions" TEXT[],
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Role_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Person" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "businessId" UUID NOT NULL,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "alias" TEXT,
    "organisation" TEXT,
    "dob" DATE,
    "phone" TEXT,
    "email" TEXT,
    "town" TEXT,
    "nation" TEXT,
    "localAuthority" TEXT,
    "language" TEXT NOT NULL DEFAULT 'English',
    "accessNeeds" TEXT,
    "contactSafety" TEXT NOT NULL DEFAULT 'UNKNOWN',
    "safeChannel" TEXT,
    "safeWindow" TEXT,
    "voicemailAllowed" BOOLEAN NOT NULL DEFAULT false,
    "contactNote" TEXT,
    "gender" TEXT,
    "ethnicity" TEXT,
    "medical" TEXT,
    "careNeeds" TEXT,
    "nextOfKin" TEXT,
    "powerOfAttorney" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Person_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConsentEvent" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "businessId" UUID NOT NULL,
    "personId" UUID NOT NULL,
    "purpose" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "note" TEXT,
    "recordedBy" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ConsentEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Relationship" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "businessId" UUID NOT NULL,
    "fromId" UUID NOT NULL,
    "toId" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Relationship_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Case" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "businessId" UUID NOT NULL,
    "reference" TEXT NOT NULL,
    "concernType" TEXT NOT NULL,
    "domesticAbuse" TEXT NOT NULL DEFAULT 'UNKNOWN',
    "summary" TEXT NOT NULL,
    "priority" TEXT NOT NULL DEFAULT 'AMBER',
    "riskLevel" TEXT,
    "stage" TEXT NOT NULL DEFAULT 'NEW',
    "nation" TEXT,
    "ownerId" UUID,
    "assessorId" UUID,
    "previousId" UUID,
    "openedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastContactAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closureNote" TEXT,
    "closedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Case_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CaseParticipant" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "businessId" UUID NOT NULL,
    "caseId" UUID NOT NULL,
    "personId" UUID NOT NULL,
    "role" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CaseParticipant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InboxItem" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "businessId" UUID NOT NULL,
    "externalKey" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "receivedAt" TIMESTAMPTZ(3) NOT NULL,
    "sender" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "priority" TEXT NOT NULL DEFAULT 'AMBER',
    "status" TEXT NOT NULL DEFAULT 'NEW',
    "outOfHours" BOOLEAN NOT NULL DEFAULT false,
    "claimedById" UUID,
    "duplicateOfId" UUID,
    "reason" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InboxItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Interaction" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "businessId" UUID NOT NULL,
    "channel" TEXT NOT NULL,
    "direction" TEXT NOT NULL,
    "receivedAt" TIMESTAMPTZ(3) NOT NULL,
    "withinRemit" BOOLEAN NOT NULL,
    "outsideRemitReason" TEXT,
    "enquiryType" TEXT NOT NULL,
    "domesticAbuse" TEXT NOT NULL,
    "anonymous" BOOLEAN NOT NULL DEFAULT false,
    "summary" TEXT NOT NULL,
    "advice" TEXT,
    "nation" TEXT,
    "submissionKey" TEXT NOT NULL,
    "custom" JSONB NOT NULL DEFAULT '{}',
    "personId" UUID,
    "caseId" UUID,
    "handlerId" UUID NOT NULL,
    "inboxItemId" UUID,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Interaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Note" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "businessId" UUID NOT NULL,
    "caseId" UUID NOT NULL,
    "authorId" UUID NOT NULL,
    "body" TEXT NOT NULL,
    "restricted" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Note_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Assessment" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "businessId" UUID NOT NULL,
    "caseId" UUID NOT NULL,
    "assessorId" UUID NOT NULL,
    "reviewerId" UUID,
    "version" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'SUBMITTED',
    "indicators" TEXT[],
    "dashScore" INTEGER,
    "riskLevel" TEXT NOT NULL,
    "priority" TEXT NOT NULL,
    "rationale" TEXT NOT NULL,
    "safetyPlan" TEXT,
    "crimeReference" TEXT,
    "reviewDate" DATE NOT NULL,
    "reviewNote" TEXT,
    "reviewedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Assessment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Referral" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "businessId" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "caseId" UUID NOT NULL,
    "agencyId" UUID,
    "reason" TEXT NOT NULL,
    "priority" TEXT NOT NULL DEFAULT 'AMBER',
    "status" TEXT NOT NULL,
    "dueAt" TIMESTAMPTZ(3),
    "outcome" TEXT,
    "assignedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Referral_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Task" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "businessId" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "caseId" UUID,
    "personId" UUID,
    "ownerId" UUID NOT NULL,
    "dueAt" TIMESTAMPTZ(3) NOT NULL,
    "priority" TEXT NOT NULL DEFAULT 'AMBER',
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "resolution" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Task_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Outcome" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "businessId" UUID NOT NULL,
    "caseId" UUID NOT NULL,
    "phase" TEXT NOT NULL,
    "safety" INTEGER NOT NULL,
    "confidence" INTEGER NOT NULL,
    "support" INTEGER NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Outcome_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Agency" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "businessId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "service" TEXT NOT NULL,
    "nation" TEXT NOT NULL,
    "area" TEXT NOT NULL,
    "hours" TEXT NOT NULL,
    "contact" TEXT NOT NULL,
    "eligibility" TEXT NOT NULL,
    "verifiedAt" DATE NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Agency_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TrainingSession" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "businessId" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "trainer" TEXT NOT NULL,
    "venue" TEXT NOT NULL,
    "startsAt" TIMESTAMPTZ(3) NOT NULL,
    "endsAt" TIMESTAMPTZ(3) NOT NULL,
    "capacity" INTEGER NOT NULL,
    "pricePence" INTEGER NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TrainingSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Booking" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "businessId" UUID NOT NULL,
    "sessionId" UUID NOT NULL,
    "reference" TEXT NOT NULL,
    "organisation" TEXT NOT NULL,
    "contactName" TEXT NOT NULL,
    "contactEmail" TEXT NOT NULL,
    "seats" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "attended" INTEGER,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Booking_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Agreement" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "businessId" UUID NOT NULL,
    "reference" TEXT NOT NULL,
    "bookingId" UUID NOT NULL,
    "organisation" TEXT NOT NULL,
    "seats" INTEGER NOT NULL,
    "unitPence" INTEGER NOT NULL,
    "deliverables" TEXT NOT NULL,
    "startsAt" DATE NOT NULL,
    "endsAt" DATE NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "acceptedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Agreement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Invoice" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "businessId" UUID NOT NULL,
    "number" TEXT NOT NULL,
    "agreementId" UUID NOT NULL,
    "organisation" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unitPence" INTEGER NOT NULL,
    "discountPence" INTEGER NOT NULL DEFAULT 0,
    "taxBasisPoints" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "issuedAt" DATE,
    "dueAt" DATE,
    "voidReason" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Invoice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Payment" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "businessId" UUID NOT NULL,
    "invoiceId" UUID NOT NULL,
    "reference" TEXT NOT NULL,
    "amountPence" INTEGER NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Activity" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "businessId" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "nation" TEXT NOT NULL,
    "location" TEXT NOT NULL,
    "startsAt" TIMESTAMPTZ(3) NOT NULL,
    "attendees" INTEGER NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Activity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ResourceEntry" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "businessId" UUID NOT NULL,
    "activityId" UUID NOT NULL,
    "resource" TEXT NOT NULL,
    "change" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ResourceEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FormField" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "businessId" UUID NOT NULL,
    "entity" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "options" TEXT[],
    "required" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "position" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FormField_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConnectorRun" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "businessId" UUID NOT NULL,
    "connector" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "events" INTEGER NOT NULL,
    "detail" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ConnectorRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GovernanceRequest" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "businessId" UUID NOT NULL,
    "reference" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'RECEIVED',
    "identityVerified" BOOLEAN NOT NULL DEFAULT false,
    "redactionChecked" BOOLEAN NOT NULL DEFAULT false,
    "ownerId" UUID,
    "dueAt" DATE NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GovernanceRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RetentionRule" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "businessId" UUID NOT NULL,
    "category" TEXT NOT NULL,
    "months" INTEGER NOT NULL,
    "hold" BOOLEAN NOT NULL DEFAULT false,
    "holdReason" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RetentionRule_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Role_businessId_id_key" ON "Role"("businessId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Role_businessId_name_key" ON "Role"("businessId", "name");

-- CreateIndex
CREATE INDEX "Person_businessId_lastName_idx" ON "Person"("businessId", "lastName");

-- CreateIndex
CREATE UNIQUE INDEX "Person_businessId_id_key" ON "Person"("businessId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "ConsentEvent_businessId_id_key" ON "ConsentEvent"("businessId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Relationship_businessId_id_key" ON "Relationship"("businessId", "id");

-- CreateIndex
CREATE INDEX "Case_businessId_stage_idx" ON "Case"("businessId", "stage");

-- CreateIndex
CREATE INDEX "Case_businessId_ownerId_idx" ON "Case"("businessId", "ownerId");

-- CreateIndex
CREATE UNIQUE INDEX "Case_businessId_id_key" ON "Case"("businessId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Case_businessId_reference_key" ON "Case"("businessId", "reference");

-- CreateIndex
CREATE UNIQUE INDEX "CaseParticipant_businessId_id_key" ON "CaseParticipant"("businessId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "CaseParticipant_businessId_caseId_personId_role_key" ON "CaseParticipant"("businessId", "caseId", "personId", "role");

-- CreateIndex
CREATE INDEX "InboxItem_businessId_status_idx" ON "InboxItem"("businessId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "InboxItem_businessId_id_key" ON "InboxItem"("businessId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "InboxItem_businessId_externalKey_key" ON "InboxItem"("businessId", "externalKey");

-- CreateIndex
CREATE INDEX "Interaction_businessId_receivedAt_idx" ON "Interaction"("businessId", "receivedAt");

-- CreateIndex
CREATE UNIQUE INDEX "Interaction_businessId_id_key" ON "Interaction"("businessId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Interaction_businessId_submissionKey_key" ON "Interaction"("businessId", "submissionKey");

-- CreateIndex
CREATE UNIQUE INDEX "Note_businessId_id_key" ON "Note"("businessId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Assessment_businessId_id_key" ON "Assessment"("businessId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Assessment_businessId_caseId_version_key" ON "Assessment"("businessId", "caseId", "version");

-- CreateIndex
CREATE INDEX "Referral_businessId_status_idx" ON "Referral"("businessId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "Referral_businessId_id_key" ON "Referral"("businessId", "id");

-- CreateIndex
CREATE INDEX "Task_businessId_ownerId_status_idx" ON "Task"("businessId", "ownerId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "Task_businessId_id_key" ON "Task"("businessId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Outcome_businessId_id_key" ON "Outcome"("businessId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Outcome_businessId_caseId_phase_key" ON "Outcome"("businessId", "caseId", "phase");

-- CreateIndex
CREATE UNIQUE INDEX "Agency_businessId_id_key" ON "Agency"("businessId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "TrainingSession_businessId_id_key" ON "TrainingSession"("businessId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Booking_businessId_id_key" ON "Booking"("businessId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Booking_businessId_reference_key" ON "Booking"("businessId", "reference");

-- CreateIndex
CREATE UNIQUE INDEX "Agreement_businessId_id_key" ON "Agreement"("businessId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Agreement_businessId_bookingId_key" ON "Agreement"("businessId", "bookingId");

-- CreateIndex
CREATE UNIQUE INDEX "Agreement_businessId_reference_key" ON "Agreement"("businessId", "reference");

-- CreateIndex
CREATE UNIQUE INDEX "Invoice_businessId_id_key" ON "Invoice"("businessId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Invoice_businessId_agreementId_key" ON "Invoice"("businessId", "agreementId");

-- CreateIndex
CREATE UNIQUE INDEX "Invoice_businessId_number_key" ON "Invoice"("businessId", "number");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_businessId_id_key" ON "Payment"("businessId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_businessId_reference_key" ON "Payment"("businessId", "reference");

-- CreateIndex
CREATE UNIQUE INDEX "Activity_businessId_id_key" ON "Activity"("businessId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "ResourceEntry_businessId_id_key" ON "ResourceEntry"("businessId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "FormField_businessId_id_key" ON "FormField"("businessId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "FormField_businessId_entity_key_key" ON "FormField"("businessId", "entity", "key");

-- CreateIndex
CREATE UNIQUE INDEX "ConnectorRun_businessId_id_key" ON "ConnectorRun"("businessId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "GovernanceRequest_businessId_id_key" ON "GovernanceRequest"("businessId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "GovernanceRequest_businessId_reference_key" ON "GovernanceRequest"("businessId", "reference");

-- CreateIndex
CREATE UNIQUE INDEX "RetentionRule_businessId_id_key" ON "RetentionRule"("businessId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "RetentionRule_businessId_category_key" ON "RetentionRule"("businessId", "category");

-- CreateIndex
CREATE UNIQUE INDEX "Business_demoNumber_key" ON "Business"("demoNumber");

-- CreateIndex
CREATE UNIQUE INDEX "Business_demoTokenHash_key" ON "Business"("demoTokenHash");

-- CreateIndex
CREATE UNIQUE INDEX "User_businessId_id_key" ON "User"("businessId", "id");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_businessId_roleId_fkey" FOREIGN KEY ("businessId", "roleId") REFERENCES "Role"("businessId", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "Counter" ADD CONSTRAINT "Counter_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Role" ADD CONSTRAINT "Role_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Person" ADD CONSTRAINT "Person_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsentEvent" ADD CONSTRAINT "ConsentEvent_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsentEvent" ADD CONSTRAINT "ConsentEvent_businessId_personId_fkey" FOREIGN KEY ("businessId", "personId") REFERENCES "Person"("businessId", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "Relationship" ADD CONSTRAINT "Relationship_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Relationship" ADD CONSTRAINT "Relationship_businessId_fromId_fkey" FOREIGN KEY ("businessId", "fromId") REFERENCES "Person"("businessId", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "Relationship" ADD CONSTRAINT "Relationship_businessId_toId_fkey" FOREIGN KEY ("businessId", "toId") REFERENCES "Person"("businessId", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "Case" ADD CONSTRAINT "Case_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Case" ADD CONSTRAINT "Case_businessId_ownerId_fkey" FOREIGN KEY ("businessId", "ownerId") REFERENCES "User"("businessId", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "Case" ADD CONSTRAINT "Case_businessId_assessorId_fkey" FOREIGN KEY ("businessId", "assessorId") REFERENCES "User"("businessId", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "Case" ADD CONSTRAINT "Case_businessId_previousId_fkey" FOREIGN KEY ("businessId", "previousId") REFERENCES "Case"("businessId", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "CaseParticipant" ADD CONSTRAINT "CaseParticipant_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CaseParticipant" ADD CONSTRAINT "CaseParticipant_businessId_caseId_fkey" FOREIGN KEY ("businessId", "caseId") REFERENCES "Case"("businessId", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "CaseParticipant" ADD CONSTRAINT "CaseParticipant_businessId_personId_fkey" FOREIGN KEY ("businessId", "personId") REFERENCES "Person"("businessId", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "InboxItem" ADD CONSTRAINT "InboxItem_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InboxItem" ADD CONSTRAINT "InboxItem_businessId_claimedById_fkey" FOREIGN KEY ("businessId", "claimedById") REFERENCES "User"("businessId", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "InboxItem" ADD CONSTRAINT "InboxItem_businessId_duplicateOfId_fkey" FOREIGN KEY ("businessId", "duplicateOfId") REFERENCES "InboxItem"("businessId", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "Interaction" ADD CONSTRAINT "Interaction_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Interaction" ADD CONSTRAINT "Interaction_businessId_personId_fkey" FOREIGN KEY ("businessId", "personId") REFERENCES "Person"("businessId", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "Interaction" ADD CONSTRAINT "Interaction_businessId_caseId_fkey" FOREIGN KEY ("businessId", "caseId") REFERENCES "Case"("businessId", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "Interaction" ADD CONSTRAINT "Interaction_businessId_handlerId_fkey" FOREIGN KEY ("businessId", "handlerId") REFERENCES "User"("businessId", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "Interaction" ADD CONSTRAINT "Interaction_businessId_inboxItemId_fkey" FOREIGN KEY ("businessId", "inboxItemId") REFERENCES "InboxItem"("businessId", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "Note" ADD CONSTRAINT "Note_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Note" ADD CONSTRAINT "Note_businessId_caseId_fkey" FOREIGN KEY ("businessId", "caseId") REFERENCES "Case"("businessId", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "Note" ADD CONSTRAINT "Note_businessId_authorId_fkey" FOREIGN KEY ("businessId", "authorId") REFERENCES "User"("businessId", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "Assessment" ADD CONSTRAINT "Assessment_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Assessment" ADD CONSTRAINT "Assessment_businessId_caseId_fkey" FOREIGN KEY ("businessId", "caseId") REFERENCES "Case"("businessId", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "Assessment" ADD CONSTRAINT "Assessment_businessId_assessorId_fkey" FOREIGN KEY ("businessId", "assessorId") REFERENCES "User"("businessId", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "Assessment" ADD CONSTRAINT "Assessment_businessId_reviewerId_fkey" FOREIGN KEY ("businessId", "reviewerId") REFERENCES "User"("businessId", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "Referral" ADD CONSTRAINT "Referral_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Referral" ADD CONSTRAINT "Referral_businessId_caseId_fkey" FOREIGN KEY ("businessId", "caseId") REFERENCES "Case"("businessId", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "Referral" ADD CONSTRAINT "Referral_businessId_agencyId_fkey" FOREIGN KEY ("businessId", "agencyId") REFERENCES "Agency"("businessId", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_businessId_caseId_fkey" FOREIGN KEY ("businessId", "caseId") REFERENCES "Case"("businessId", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_businessId_personId_fkey" FOREIGN KEY ("businessId", "personId") REFERENCES "Person"("businessId", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_businessId_ownerId_fkey" FOREIGN KEY ("businessId", "ownerId") REFERENCES "User"("businessId", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "Outcome" ADD CONSTRAINT "Outcome_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Outcome" ADD CONSTRAINT "Outcome_businessId_caseId_fkey" FOREIGN KEY ("businessId", "caseId") REFERENCES "Case"("businessId", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "Agency" ADD CONSTRAINT "Agency_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingSession" ADD CONSTRAINT "TrainingSession_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_businessId_sessionId_fkey" FOREIGN KEY ("businessId", "sessionId") REFERENCES "TrainingSession"("businessId", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "Agreement" ADD CONSTRAINT "Agreement_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Agreement" ADD CONSTRAINT "Agreement_businessId_bookingId_fkey" FOREIGN KEY ("businessId", "bookingId") REFERENCES "Booking"("businessId", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_businessId_agreementId_fkey" FOREIGN KEY ("businessId", "agreementId") REFERENCES "Agreement"("businessId", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_businessId_invoiceId_fkey" FOREIGN KEY ("businessId", "invoiceId") REFERENCES "Invoice"("businessId", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "Activity" ADD CONSTRAINT "Activity_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResourceEntry" ADD CONSTRAINT "ResourceEntry_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResourceEntry" ADD CONSTRAINT "ResourceEntry_businessId_activityId_fkey" FOREIGN KEY ("businessId", "activityId") REFERENCES "Activity"("businessId", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "FormField" ADD CONSTRAINT "FormField_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConnectorRun" ADD CONSTRAINT "ConnectorRun_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GovernanceRequest" ADD CONSTRAINT "GovernanceRequest_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GovernanceRequest" ADD CONSTRAINT "GovernanceRequest_businessId_ownerId_fkey" FOREIGN KEY ("businessId", "ownerId") REFERENCES "User"("businessId", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "RetentionRule" ADD CONSTRAINT "RetentionRule_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_amounts" CHECK ("quantity" > 0 AND "unitPence" >= 0 AND "discountPence" BETWEEN 0 AND "quantity" * "unitPence" AND "taxBasisPoints" BETWEEN 0 AND 10000);
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_positive" CHECK ("amountPence" > 0);
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_seats" CHECK ("seats" > 0);
CREATE SEQUENCE demo_number_seq;
GRANT USAGE ON SEQUENCE demo_number_seq TO hourglass_app;

-- Same isolation rule for every business table
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['Role','Counter','Person','ConsentEvent','Relationship','Case','CaseParticipant','InboxItem','Interaction','Note','Assessment','Referral','Task','Outcome','Agency','TrainingSession','Booking','Agreement','Invoice','Payment','Activity','ResourceEntry','FormField','ConnectorRun','GovernanceRequest','RetentionRule'] LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON %I TO hourglass_app', t);
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY scoped ON %I TO hourglass_app USING (scope_is_system() OR "businessId" = scope_business_id()) WITH CHECK (scope_is_system() OR "businessId" = scope_business_id())', t);
  END LOOP;
END $$;
