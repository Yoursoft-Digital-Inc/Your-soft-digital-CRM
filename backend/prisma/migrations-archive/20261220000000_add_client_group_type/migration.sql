-- Client groups remember their type (segment, tier, industry, region, custom).
ALTER TABLE "ClientGroup" ADD COLUMN IF NOT EXISTS "type" TEXT NOT NULL DEFAULT 'custom';
