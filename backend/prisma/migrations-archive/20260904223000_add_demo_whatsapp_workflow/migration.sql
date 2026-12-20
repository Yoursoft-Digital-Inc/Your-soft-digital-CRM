ALTER TABLE "DemoRequest"
ADD COLUMN "whatsappConsent" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "whatsappConsentAt" TIMESTAMP(3),
ADD COLUMN "whatsappOptedOutAt" TIMESTAMP(3),
ADD COLUMN "whatsappConfirmationAttemptedAt" TIMESTAMP(3),
ADD COLUMN "whatsappConfirmationSentAt" TIMESTAMP(3),
ADD COLUMN "whatsappReminder24hAttemptedAt" TIMESTAMP(3),
ADD COLUMN "whatsappReminder24hSentAt" TIMESTAMP(3),
ADD COLUMN "whatsappReminder1hAttemptedAt" TIMESTAMP(3),
ADD COLUMN "whatsappReminder1hSentAt" TIMESTAMP(3),
ADD COLUMN "lastWhatsappMessageSid" TEXT,
ADD COLUMN "lastWhatsappStatus" TEXT,
ADD COLUMN "lastWhatsappStatusAt" TIMESTAMP(3),
ADD COLUMN "lastWhatsappError" TEXT,
ADD COLUMN "lastWhatsappInboundAt" TIMESTAMP(3),
ADD COLUMN "lastWhatsappInboundBody" TEXT;

CREATE INDEX "DemoRequest_phone_whatsappConsent_idx" ON "DemoRequest"("phone", "whatsappConsent");
CREATE INDEX "DemoRequest_scheduledStart_whatsappConsent_idx" ON "DemoRequest"("scheduledStart", "whatsappConsent");
