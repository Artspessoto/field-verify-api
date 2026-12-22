-- Add immutable merchant coordinate snapshot columns to audits
ALTER TABLE "audits" ADD COLUMN "merchant_lat" DOUBLE PRECISION;
ALTER TABLE "audits" ADD COLUMN "merchant_long" DOUBLE PRECISION;

-- Backfill existing audits from their associated merchant's coordinates
UPDATE "audits" AS a
SET
  "merchant_lat" = m."latitude",
  "merchant_long" = m."longitude"
FROM "merchants" AS m
WHERE a."merchant_id" = m."id"
  AND (a."merchant_lat" IS NULL OR a."merchant_long" IS NULL);

-- Enforce NOT NULL once backfilled
ALTER TABLE "audits" ALTER COLUMN "merchant_lat" SET NOT NULL;
ALTER TABLE "audits" ALTER COLUMN "merchant_long" SET NOT NULL;
