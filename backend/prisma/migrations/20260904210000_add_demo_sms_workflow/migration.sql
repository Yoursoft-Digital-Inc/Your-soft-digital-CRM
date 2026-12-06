ALTER TABLE "DemoRequest"
ADD COLUMN "smsConsent" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "smsConsentAt" TIMESTAMP(3),
ADD COLUMN "smsOptedOutAt" TIMESTAMP(3),
ADD COLUMN "smsConfirmationAttemptedAt" TIMESTAMP(3),
ADD COLUMN "smsConfirmationSentAt" TIMESTAMP(3),
ADD COLUMN "smsReminder24hAttemptedAt" TIMESTAMP(3),
ADD COLUMN "smsReminder24hSentAt" TIMESTAMP(3),
ADD COLUMN "smsReminder1hAttemptedAt" TIMESTAMP(3),
ADD COLUMN "smsReminder1hSentAt" TIMESTAMP(3),
ADD COLUMN "lastSmsMessageSid" TEXT,
ADD COLUMN "lastSmsStatus" TEXT,
ADD COLUMN "lastSmsStatusAt" TIMESTAMP(3),
ADD COLUMN "lastSmsError" TEXT,
ADD COLUMN "lastSmsInboundAt" TIMESTAMP(3),
ADD COLUMN "lastSmsInboundBody" TEXT;

CREATE INDEX "DemoRequest_phone_smsConsent_idx" ON "DemoRequest"("phone", "smsConsent");
CREATE INDEX "DemoRequest_scheduledStart_smsConsent_idx" ON "DemoRequest"("scheduledStart", "smsConsent");
