-- CreateEnum
CREATE TYPE "MerchantVerificationStatus" AS ENUM ('UNVERIFIED', 'VERIFIED', 'REJECTED', 'FRAUD_SUSPECT');

-- AlterTable
ALTER TABLE "merchants" ADD COLUMN     "last_decision_audit_id" TEXT,
ADD COLUMN     "verification_status" "MerchantVerificationStatus" NOT NULL DEFAULT 'UNVERIFIED',
ADD COLUMN     "verified_at" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "merchants_verification_status_idx" ON "merchants"("verification_status");
