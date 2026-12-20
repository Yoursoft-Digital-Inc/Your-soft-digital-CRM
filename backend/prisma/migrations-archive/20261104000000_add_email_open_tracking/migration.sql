ALTER TABLE "Email" ADD COLUMN "trackOpens" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Email" ADD COLUMN "openTrackingToken" TEXT;
ALTER TABLE "Email" ADD COLUMN "firstOpenedAt" TIMESTAMP(3);
ALTER TABLE "Email" ADD COLUMN "lastOpenedAt" TIMESTAMP(3);
ALTER TABLE "Email" ADD COLUMN "openCount" INTEGER NOT NULL DEFAULT 0;
CREATE UNIQUE INDEX "Email_openTrackingToken_key" ON "Email"("openTrackingToken");
