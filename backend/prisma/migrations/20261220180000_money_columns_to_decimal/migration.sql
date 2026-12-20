-- Money columns move from double precision (Float) to exact DECIMAL.
-- Amounts and totals: DECIMAL(12,2). Per-unit rates (per sq ft, per unit,
-- labour rate): DECIMAL(12,4) so sub-cent rates are not cut.
-- Postgres rounds existing values half away from zero to the new scale
-- (e.g. 19.999999999 -> 20.00, 0.30000000000000004 -> 0.30). The ALTERs run
-- in one transaction; a value above 9,999,999,999.99 (or 99,999,999.9999 for
-- rates) or an Infinity would abort the migration with no change.

-- AlterTable
ALTER TABLE "RoofEstimate" ALTER COLUMN "pricePerSqft" SET DATA TYPE DECIMAL(12,4),
ALTER COLUMN "totalEstimate" SET DATA TYPE DECIMAL(12,2),
ALTER COLUMN "shinglePricePerSq" SET DATA TYPE DECIMAL(12,2),
ALTER COLUMN "underlaymentCost" SET DATA TYPE DECIMAL(12,2),
ALTER COLUMN "iceWaterShieldCost" SET DATA TYPE DECIMAL(12,2),
ALTER COLUMN "ridgeCapCost" SET DATA TYPE DECIMAL(12,2),
ALTER COLUMN "starterStripCost" SET DATA TYPE DECIMAL(12,2),
ALTER COLUMN "flashingCostWizard" SET DATA TYPE DECIMAL(12,2),
ALTER COLUMN "ventCostWizard" SET DATA TYPE DECIMAL(12,2),
ALTER COLUMN "nailsAccessoriesCost" SET DATA TYPE DECIMAL(12,2),
ALTER COLUMN "totalMaterialCost" SET DATA TYPE DECIMAL(12,2),
ALTER COLUMN "laborCostPerSquare" SET DATA TYPE DECIMAL(12,2),
ALTER COLUMN "laborRatePerWorker" SET DATA TYPE DECIMAL(12,2),
ALTER COLUMN "totalLaborCost" SET DATA TYPE DECIMAL(12,2),
ALTER COLUMN "dumpsterCost" SET DATA TYPE DECIMAL(12,2),
ALTER COLUMN "permitCost" SET DATA TYPE DECIMAL(12,2),
ALTER COLUMN "deliveryFee" SET DATA TYPE DECIMAL(12,2),
ALTER COLUMN "equipmentRentalCost" SET DATA TYPE DECIMAL(12,2),
ALTER COLUMN "disposalFee" SET DATA TYPE DECIMAL(12,2),
ALTER COLUMN "totalEquipmentCost" SET DATA TYPE DECIMAL(12,2),
ALTER COLUMN "overheadAmount" SET DATA TYPE DECIMAL(12,2),
ALTER COLUMN "profitAmount" SET DATA TYPE DECIMAL(12,2),
ALTER COLUMN "taxAmount" SET DATA TYPE DECIMAL(12,2),
ALTER COLUMN "finalEstimatePrice" SET DATA TYPE DECIMAL(12,2);

-- AlterTable
ALTER TABLE "RoofEstimateSettings" ALTER COLUMN "defaultPricePerSqft" SET DATA TYPE DECIMAL(12,4);

-- AlterTable
ALTER TABLE "RoofLaborRate" ALTER COLUMN "rate" SET DATA TYPE DECIMAL(12,4);

-- AlterTable
ALTER TABLE "RoofMaterial" ALTER COLUMN "defaultPrice" SET DATA TYPE DECIMAL(12,4);

-- AlterTable
ALTER TABLE "RoofTakeoff" ALTER COLUMN "laborRatePerSqft" SET DATA TYPE DECIMAL(12,4),
ALTER COLUMN "laborCost" SET DATA TYPE DECIMAL(12,2),
ALTER COLUMN "materialCost" SET DATA TYPE DECIMAL(12,2),
ALTER COLUMN "accessoryCost" SET DATA TYPE DECIMAL(12,2),
ALTER COLUMN "tearOffCost" SET DATA TYPE DECIMAL(12,2),
ALTER COLUMN "subtotal" SET DATA TYPE DECIMAL(12,2),
ALTER COLUMN "profit" SET DATA TYPE DECIMAL(12,2),
ALTER COLUMN "totalPrice" SET DATA TYPE DECIMAL(12,2);

-- AlterTable
ALTER TABLE "RoofTakeoffItem" ALTER COLUMN "unitPrice" SET DATA TYPE DECIMAL(12,4),
ALTER COLUMN "totalPrice" SET DATA TYPE DECIMAL(12,2);

-- AlterTable
ALTER TABLE "Wallet" ALTER COLUMN "balance" SET DATA TYPE DECIMAL(12,2);

-- AlterTable
ALTER TABLE "WalletTransaction" ALTER COLUMN "amount" SET DATA TYPE DECIMAL(12,2),
ALTER COLUMN "balanceAfter" SET DATA TYPE DECIMAL(12,2);

