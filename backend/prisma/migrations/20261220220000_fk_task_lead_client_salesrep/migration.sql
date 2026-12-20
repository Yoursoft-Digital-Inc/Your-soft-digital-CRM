-- Final-A #135: foreign keys for three soft links. Orphan checks on the local
-- zodo_e2e copy returned 0 for each (see prisma/FK-AUDIT.md). Before applying
-- to another database, run the orphan queries in FK-AUDIT.md; a non-zero
-- result makes ADD CONSTRAINT fail, so clean those rows first.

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

