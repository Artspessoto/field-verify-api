-- Drop old unique constraint on encrypted document (now using random-IV AES-256-GCM + HMAC blind index)
DROP INDEX IF EXISTS "users_document_key";

-- Add HMAC-SHA256 blind index column for encrypted CPF lookups
ALTER TABLE "users" ADD COLUMN "document_hash" TEXT;
UPDATE "users" SET "document_hash" = "document" WHERE "document_hash" IS NULL;
ALTER TABLE "users" ALTER COLUMN "document_hash" SET NOT NULL;
CREATE UNIQUE INDEX "users_document_hash_key" ON "users"("document_hash");

-- Add automated anti-fraud risk analysis fields to audits
ALTER TABLE "audits" ADD COLUMN "risk_score" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "audits" ADD COLUMN "risk_flags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

-- Create append-only immutable audit decision log table
CREATE TABLE "audit_decision_logs" (
    "id" TEXT NOT NULL,
    "audit_id" TEXT NOT NULL,
    "actor_id" TEXT NOT NULL,
    "previous_status" "AuditStatus" NOT NULL,
    "new_status" "AuditStatus" NOT NULL,
    "reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_decision_logs_pkey" PRIMARY KEY ("id")
);

-- Indexes for query performance and anti-fraud concurrency integrity
CREATE INDEX "tokens_user_id_type_idx" ON "tokens"("user_id", "type");
CREATE INDEX "audits_merchant_id_status_idx" ON "audits"("merchant_id", "status");
CREATE INDEX "audits_status_risk_score_idx" ON "audits"("status", "risk_score");
CREATE INDEX "audit_decision_logs_audit_id_created_at_idx" ON "audit_decision_logs"("audit_id", "created_at");

-- Partial unique index: guarantees at the database level that an agent can have at most one PENDING audit
CREATE UNIQUE INDEX "audits_one_pending_per_agent_idx" ON "audits"("user_id") WHERE ("status" = 'PENDING');

-- Foreign keys
ALTER TABLE "audit_decision_logs" ADD CONSTRAINT "audit_decision_logs_audit_id_fkey" FOREIGN KEY ("audit_id") REFERENCES "audits"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "audit_decision_logs" ADD CONSTRAINT "audit_decision_logs_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
