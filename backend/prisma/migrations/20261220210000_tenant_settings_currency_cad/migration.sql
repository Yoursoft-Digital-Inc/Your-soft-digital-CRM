-- New workspaces default to CAD (Canadian roofing CRM, Final-A #111).
-- Existing workspaces keep the currency they chose; only the column default changes.
ALTER TABLE "TenantSettings" ALTER COLUMN "currency" SET DEFAULT 'CAD';
