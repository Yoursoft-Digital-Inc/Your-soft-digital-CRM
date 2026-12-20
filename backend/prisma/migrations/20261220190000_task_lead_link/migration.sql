-- AlterTable
ALTER TABLE "Task" ADD COLUMN     "leadId" TEXT;

-- CreateIndex
CREATE INDEX "Task_leadId_idx" ON "Task"("leadId");
