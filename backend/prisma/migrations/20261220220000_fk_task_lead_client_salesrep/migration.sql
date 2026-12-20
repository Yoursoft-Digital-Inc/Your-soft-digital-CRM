-- Final-A #135: foreign keys for three soft links. Orphan checks on the local
-- zodo_e2e copy returned 0 for each (see prisma/FK-AUDIT.md). Before applying
-- to another database, run the orphan queries in FK-AUDIT.md; a non-zero
-- result makes ADD CONSTRAINT fail, so clean those rows first.

-- Repair before the constraints: jobs created through the old Add Job form
-- stored the sales rep's login (User) id instead of their Employee id. Point
-- them at the employee for that user in the same company, then clear any id
-- that still matches nothing, so ADD CONSTRAINT cannot fail on old rows.
UPDATE "Project" p
SET "salesRepId" = e."id"
FROM "Employee" e
WHERE e."userId" = p."salesRepId"
  AND e."tenantId" = p."tenantId"
  AND NOT EXISTS (SELECT 1 FROM "Employee" x WHERE x."id" = p."salesRepId");

UPDATE "Project" p SET "salesRepId" = NULL
WHERE p."salesRepId" IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM "Employee" e WHERE e."id" = p."salesRepId");

UPDATE "Task" t SET "leadId" = NULL
WHERE t."leadId" IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM "Lead" l WHERE l."id" = t."leadId");

UPDATE "Lead" l SET "convertedToClientId" = NULL
WHERE l."convertedToClientId" IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM "Client" c WHERE c."id" = l."convertedToClientId");

-- CreateIndex
CREATE INDEX "Lead_convertedToClientId_idx" ON "Lead"("convertedToClientId");

-- CreateIndex
CREATE INDEX "Project_salesRepId_idx" ON "Project"("salesRepId");

-- AddForeignKey
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_convertedToClientId_fkey" FOREIGN KEY ("convertedToClientId") REFERENCES "Client"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Project" ADD CONSTRAINT "Project_salesRepId_fkey" FOREIGN KEY ("salesRepId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

