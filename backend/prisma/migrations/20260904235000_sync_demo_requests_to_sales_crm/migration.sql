ALTER TABLE "DemoRequest"
ADD COLUMN "crmLeadId" TEXT,
ADD COLUMN "crmLeadTenantId" TEXT,
ADD COLUMN "crmSyncedAt" TIMESTAMP(3),
ADD COLUMN "lastCrmSyncError" TEXT;

CREATE INDEX "DemoRequest_crmLeadTenantId_crmLeadId_idx"
ON "DemoRequest"("crmLeadTenantId", "crmLeadId");
