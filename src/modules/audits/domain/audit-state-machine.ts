import {
  Audit,
  AuditStatus,
  Merchant,
  MerchantVerificationStatus,
  Role,
} from "@prisma/client";
import {
  AuditAlreadySubmittedError,
  AuditNotEvaluatedError,
  InvalidAuditStateError,
  InvalidEvidenceKeyError,
  MinimumPhotosRequiredError,
  SameAuditStatusError,
  SelfEvaluationNotAllowedError,
  StaleMerchantLocationError,
  SupervisorReviewRequiredError,
  UnauthorizedAuditAccessError,
} from "~/shared/errors/domain-errors";

export type DecisionStatus = "APPROVED" | "REJECTED" | "FRAUD_SUSPECT";

export const AUDIT_TO_MERCHANT_STATUS: Record<
  DecisionStatus,
  MerchantVerificationStatus
> = {
  APPROVED: "VERIFIED",
  REJECTED: "REJECTED",
  FRAUD_SUSPECT: "FRAUD_SUSPECT",
};

export const AUDIT_POLICY_CONSTANTS = {
  MAX_DISTANCE_KM: 0.1, //100m
  MIN_STAY_MINUTES: 20,
  MIN_UNIQUE_PHOTOS: 3,
} as const;

export function assertAgentOwnsPendingAudit(
  audit: Audit,
  agentId: string,
  operation: "submit" | "upload",
): void {
  if (audit.user_id !== agentId) {
    throw new UnauthorizedAuditAccessError();
  }

  if (audit.status !== "PENDING") {
    if (operation === "submit") {
      throw new AuditAlreadySubmittedError();
    }
    throw new InvalidAuditStateError(
      "Upload URLs can only be generated while the audit is PENDING.",
    );
  }
}

export function validateAuditEvidenceKeys(
  auditId: string,
  evidenceKeys: string[],
): string[] {
  const expectedPrefix = `audits/${auditId}/`;
  const uniqueKeys = Array.from(new Set(evidenceKeys.map((k) => k.trim())));

  if (uniqueKeys.length < AUDIT_POLICY_CONSTANTS.MIN_UNIQUE_PHOTOS) {
    throw new MinimumPhotosRequiredError();
  }

  for (const key of uniqueKeys) {
    if (
      !key.startsWith(expectedPrefix) ||
      key.includes("..") ||
      key.length <= expectedPrefix.length
    ) {
      throw new InvalidEvidenceKeyError();
    }
  }

  return uniqueKeys;
}

export function assertCanViewAuditDetails(
  audit: Audit,
  actorId: string,
  actorRole: Role,
): void {
  if (actorRole === "AGENT" && audit.user_id !== actorId) {
    throw new UnauthorizedAuditAccessError();
  }
}

export function assertCanEvaluateAudit(
  audit: Audit,
  supervisorId: string,
  targetStatus: DecisionStatus,
  supervisorReview?: string | null,
): void {
  if (audit.user_id === supervisorId) {
    throw new SelfEvaluationNotAllowedError();
  }

  if (audit.status !== "IN_REVIEW") {
    throw new InvalidAuditStateError(
      "Audit must be in IN_REVIEW status to be evaluated.",
    );
  }

  const requiresJustification =
    targetStatus === "REJECTED" ||
    targetStatus === "FRAUD_SUSPECT" ||
    audit.risk_score >= 40; //audit with risk with high score requires a justification
  if (
    requiresJustification &&
    (!supervisorReview || supervisorReview.trim().length < 10)
  ) {
    throw new SupervisorReviewRequiredError();
  }
}

export function assertCanOverrideAudit(
  audit: Audit,
  supervisorId: string,
  newStatus: DecisionStatus,
): void {
  if (audit.user_id === supervisorId) {
    throw new SelfEvaluationNotAllowedError();
  }

  const nonEvaluatedStatuses: AuditStatus[] = ["PENDING", "IN_REVIEW"];
  if (nonEvaluatedStatuses.includes(audit.status)) {
    throw new AuditNotEvaluatedError();
  }

  if (audit.status === newStatus) {
    throw new SameAuditStatusError();
  }
}

export function assertAuditMatchesMerchantLocation(
  audit: Audit,
  merchant: Merchant,
  targetStatus: DecisionStatus,
): void {
  if (targetStatus !== "APPROVED") {
    return;
  }

  const latChanged = audit.merchant_lat !== merchant.latitude;
  const longChanged = audit.merchant_long !== merchant.longitude;

  if (latChanged || longChanged) {
    throw new StaleMerchantLocationError();
  }
}
