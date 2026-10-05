-- Additive Stripe ledger. No existing customer balances or subscriptions are changed.
CREATE TABLE "StripeCustomer" (
  "id" TEXT PRIMARY KEY, "tenantId" TEXT NOT NULL UNIQUE,
  "mode" TEXT NOT NULL CHECK ("mode" IN ('test','live')), "customerId" TEXT UNIQUE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE TABLE "StripeConnection" (
  "id" TEXT PRIMARY KEY, "tenantId" TEXT NOT NULL UNIQUE, "accountId" TEXT NOT NULL UNIQUE,
  "mode" TEXT NOT NULL CHECK ("mode" IN ('test','live')), "status" TEXT NOT NULL DEFAULT 'PENDING',
  "chargesEnabled" BOOLEAN NOT NULL DEFAULT false, "payoutsEnabled" BOOLEAN NOT NULL DEFAULT false,
  "cardPaymentsActive" BOOLEAN NOT NULL DEFAULT false, "detailsSubmitted" BOOLEAN NOT NULL DEFAULT false,
  "createdByUserId" TEXT, "disconnectedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE TABLE "StripeOAuthState" (
  "id" TEXT PRIMARY KEY, "tokenHash" TEXT NOT NULL UNIQUE, "tenantId" TEXT NOT NULL,
  "userId" TEXT NOT NULL, "mode" TEXT NOT NULL CHECK ("mode" IN ('test','live')),
  "expiresAt" TIMESTAMP(3) NOT NULL, "consumedAt" TIMESTAMP(3), "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "StripeOAuthState_tenantId_userId_idx" ON "StripeOAuthState"("tenantId","userId");
CREATE INDEX "StripeOAuthState_expiresAt_idx" ON "StripeOAuthState"("expiresAt");
CREATE TABLE "StripeCheckout" (
  "id" TEXT PRIMARY KEY, "tenantId" TEXT NOT NULL,
  "kind" TEXT NOT NULL CHECK ("kind" IN ('WALLET','SUBSCRIPTION','INVOICE')),
  "mode" TEXT NOT NULL CHECK ("mode" IN ('test','live')),
  "requestKey" TEXT NOT NULL, "requestHash" TEXT NOT NULL,
  "amountCents" INTEGER NOT NULL CHECK ("amountCents" > 0), "currency" TEXT NOT NULL,
  "planType" TEXT, "billingCycle" TEXT, "invoiceId" TEXT, "connectedAccountId" TEXT,
  "accountScope" TEXT NOT NULL DEFAULT 'platform', "customerId" TEXT, "sessionId" TEXT,
  "paymentIntentId" TEXT, "subscriptionId" TEXT, "url" TEXT, "expiresAt" TIMESTAMP(3),
  "status" TEXT NOT NULL DEFAULT 'PENDING', "settledCents" INTEGER NOT NULL DEFAULT 0,
  "reversedCents" INTEGER NOT NULL DEFAULT 0, "refundCents" INTEGER NOT NULL DEFAULT 0,
  "disputeStatus" TEXT, "disputeEventCreated" INTEGER NOT NULL DEFAULT 0, "reconciliationReason" TEXT,
  "createdByUserId" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "StripeCheckout_account_scope_check" CHECK (
    ("kind" = 'INVOICE' AND "connectedAccountId" IS NOT NULL AND "invoiceId" IS NOT NULL AND "accountScope" = "connectedAccountId")
    OR ("kind" <> 'INVOICE' AND "connectedAccountId" IS NULL AND "invoiceId" IS NULL AND "accountScope" = 'platform')
  ),
  CONSTRAINT "StripeCheckout_settlement_check" CHECK (
    "settledCents" BETWEEN 0 AND "amountCents" AND "reversedCents" BETWEEN 0 AND "settledCents"
    AND "refundCents" BETWEEN 0 AND "amountCents"
  ),
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "StripeCheckout_tenantId_requestKey_key" ON "StripeCheckout"("tenantId","requestKey");
CREATE UNIQUE INDEX "StripeCheckout_accountScope_sessionId_key" ON "StripeCheckout"("accountScope","sessionId");
CREATE UNIQUE INDEX "StripeCheckout_accountScope_paymentIntentId_key" ON "StripeCheckout"("accountScope","paymentIntentId");
CREATE INDEX "StripeCheckout_tenantId_kind_status_idx" ON "StripeCheckout"("tenantId","kind","status");
CREATE INDEX "StripeCheckout_subscriptionId_idx" ON "StripeCheckout"("subscriptionId");
CREATE INDEX "StripeCheckout_invoiceId_idx" ON "StripeCheckout"("invoiceId");
CREATE TABLE "StripeWebhookEvent" (
  "id" TEXT PRIMARY KEY, "mode" TEXT NOT NULL, "accountScope" TEXT NOT NULL,
  "type" TEXT NOT NULL, "objectId" TEXT, "providerCreated" INTEGER NOT NULL, "payloadHash" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PROCESSING', "reason" TEXT, "processedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE "StripeSubscription" (
  "id" TEXT PRIMARY KEY, "tenantId" TEXT NOT NULL UNIQUE, "customerId" TEXT NOT NULL,
  "providerSubscriptionId" TEXT NOT NULL UNIQUE, "checkoutId" TEXT NOT NULL, "mode" TEXT NOT NULL,
  "providerStatus" TEXT NOT NULL, "paidPeriodEnd" TIMESTAMP(3), "cancelAtPeriodEnd" BOOLEAN NOT NULL DEFAULT false,
  "lastEventCreated" INTEGER NOT NULL DEFAULT 0, "reconciliationReason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE TABLE "StripeInvoiceSettlement" (
  "id" TEXT PRIMARY KEY, "tenantId" TEXT NOT NULL, "providerSubscriptionId" TEXT NOT NULL,
  "amountCents" INTEGER NOT NULL, "currency" TEXT NOT NULL, "periodEnd" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
