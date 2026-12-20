CREATE TABLE "DemoRequest" (
    "id" TEXT NOT NULL,
    "publicToken" TEXT NOT NULL,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT,
    "company" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "teamSize" TEXT NOT NULL,
    "crmInterest" TEXT NOT NULL,
    "source" TEXT,
    "notes" TEXT,
    "timezone" TEXT NOT NULL DEFAULT 'America/Toronto',
    "status" TEXT NOT NULL DEFAULT 'NEW',
    "marketingConsent" BOOLEAN NOT NULL DEFAULT false,
    "contactConsentAt" TIMESTAMP(3) NOT NULL,
    "consentVersion" TEXT NOT NULL DEFAULT '2026-09-04',
    "sourcePage" TEXT,
    "utmSource" TEXT,
    "utmMedium" TEXT,
    "utmCampaign" TEXT,
    "scheduledStart" TIMESTAMP(3),
    "scheduledEnd" TIMESTAMP(3),
    "meetingLocation" TEXT,
    "leadNotificationSentAt" TIMESTAMP(3),
    "acknowledgementSentAt" TIMESTAMP(3),
    "confirmationSentAt" TIMESTAMP(3),
    "lastEmailError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DemoRequest_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "DemoRequest_publicToken_key" ON "DemoRequest"("publicToken");
CREATE UNIQUE INDEX "DemoRequest_scheduledStart_key" ON "DemoRequest"("scheduledStart");
CREATE INDEX "DemoRequest_email_createdAt_idx" ON "DemoRequest"("email", "createdAt");
CREATE INDEX "DemoRequest_status_createdAt_idx" ON "DemoRequest"("status", "createdAt");
CREATE INDEX "DemoRequest_crmInterest_createdAt_idx" ON "DemoRequest"("crmInterest", "createdAt");
