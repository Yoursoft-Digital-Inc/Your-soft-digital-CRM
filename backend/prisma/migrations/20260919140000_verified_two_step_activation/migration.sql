ALTER TABLE "TenantSettings"
  ADD COLUMN "mfaActivationId" TEXT,
  ADD COLUMN "mfaActivatedAt" TIMESTAMP(3),
  ADD COLUMN "mfaActivatedBy" TEXT;

CREATE TABLE "TwoStepChallenge" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "purpose" TEXT NOT NULL,
  "sessionId" TEXT,
  "policyVersion" TEXT,
  "codeHash" TEXT NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "deliveredAt" TIMESTAMP(3),
  "activatedAt" TIMESTAMP(3),
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "consumedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TwoStepChallenge_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "TwoStepChallenge_userId_createdAt_idx" ON "TwoStepChallenge"("userId", "createdAt");
CREATE INDEX "TwoStepChallenge_expiresAt_idx" ON "TwoStepChallenge"("expiresAt");
