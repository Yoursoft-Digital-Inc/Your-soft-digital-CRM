CREATE TABLE "WebsiteConversation" (
  "id" TEXT NOT NULL, "tokenHash" TEXT NOT NULL, "name" TEXT NOT NULL,
  "email" TEXT, "site" TEXT NOT NULL, "pagePath" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'OPEN', "messageCount" INTEGER NOT NULL DEFAULT 0,
  "expiresAt" TIMESTAMP(3) NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL, CONSTRAINT "WebsiteConversation_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "WebsiteConversation_status_check" CHECK ("status" IN ('OPEN', 'CLOSED'))
);
CREATE UNIQUE INDEX "WebsiteConversation_tokenHash_key" ON "WebsiteConversation"("tokenHash");
CREATE INDEX "WebsiteConversation_status_updatedAt_idx" ON "WebsiteConversation"("status", "updatedAt");
CREATE TABLE "WebsiteChatMessage" (
  "id" TEXT NOT NULL, "conversationId" TEXT NOT NULL, "clientMessageId" TEXT NOT NULL,
  "message" TEXT NOT NULL, "isStaff" BOOLEAN NOT NULL DEFAULT false,
  "senderName" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "WebsiteChatMessage_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "WebsiteChatMessage_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "WebsiteConversation"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "WebsiteChatMessage_conversationId_clientMessageId_key" ON "WebsiteChatMessage"("conversationId", "clientMessageId");
CREATE INDEX "WebsiteChatMessage_conversationId_createdAt_idx" ON "WebsiteChatMessage"("conversationId", "createdAt");
CREATE TABLE "WebsiteChatPresence" ("adminId" TEXT NOT NULL, "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "WebsiteChatPresence_pkey" PRIMARY KEY ("adminId"));
CREATE TABLE "UpdateSubscriber" (
  "id" TEXT NOT NULL, "email" TEXT NOT NULL, "confirmHash" TEXT, "unsubscribeHash" TEXT NOT NULL,
  "confirmExpiresAt" TIMESTAMP(3), "confirmedAt" TIMESTAMP(3), "unsubscribedAt" TIMESTAMP(3),
  "consentAt" TIMESTAMP(3) NOT NULL, "lastMailSentAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "UpdateSubscriber_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "UpdateSubscriber_email_key" ON "UpdateSubscriber"("email");
CREATE UNIQUE INDEX "UpdateSubscriber_confirmHash_key" ON "UpdateSubscriber"("confirmHash");
CREATE UNIQUE INDEX "UpdateSubscriber_unsubscribeHash_key" ON "UpdateSubscriber"("unsubscribeHash");
