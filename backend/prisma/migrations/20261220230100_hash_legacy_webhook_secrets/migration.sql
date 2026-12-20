-- Lead-source webhook secrets written before hashing are still stored in
-- plain text. Hash them in place, in the same format as
-- common/utils/webhook-secret.ts ('sha256:' + hex SHA-256 of the UTF-8 secret),
-- so existing integrations keep working and no plain secret remains.
UPDATE "LeadSource"
SET "webhookSecret" = 'sha256:' || encode(sha256(convert_to("webhookSecret", 'UTF8')), 'hex')
WHERE "webhookSecret" IS NOT NULL AND "webhookSecret" NOT LIKE 'sha256:%';
