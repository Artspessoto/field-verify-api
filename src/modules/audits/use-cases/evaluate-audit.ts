import { Audit, AuditDecisionLog } from "@prisma/client";
import { IMerchantsRepository } from "~/modules/merchants/repositories/merchants-repository";
import { ResourceNotFoundError } from "~/shared/errors/domain-errors";
import {
  assertAuditMatchesMerchantLocation,
  assertCanEvaluateAudit,
  DecisionStatus,
} from "../domain/audit-state-machine";
import { IAuditsRepository } from "../repositories/audits-repository";

export interface EvaluateAuditInput {
  supervisorId: string;
  auditId: string;
  status: DecisionStatus;
  supervisorReview?: string | null;
}

export class EvaluateAuditUseCase {
  constructor(
    private readonly auditsRepository: IAuditsRepository,
    private readonly merchantsRepository: IMerchantsRepository,
  ) {}

  async execute({
    auditId,
    supervisorId,
    status,
    supervisorReview,
  }: EvaluateAuditInput): Promise<{
    audit: Audit;
    decisionLog: AuditDecisionLog;
  }> {
    const audit = await this.auditsRepository.findById(auditId);

    if (!audit) {
      throw new ResourceNotFoundError();
    }

    assertCanEvaluateAudit(audit, supervisorId, status, supervisorReview);

    const merchant = await this.merchantsRepository.findById(audit.merchant_id);
    if (!merchant) {
      throw new ResourceNotFoundError();
    }

    assertAuditMatchesMerchantLocation(audit, merchant, status);

    const previousStatus = audit.status;
    const normalizedReview = supervisorReview?.trim() || null;

    audit.status = status;
    audit.supervisor_id = supervisorId;
    audit.supervisor_review = normalizedReview;
    audit.validated_at = new Date();

    return this.auditsRepository.recordDecisionAtomically({
      audit,
      actorId: supervisorId,
      previousStatus,
      newStatus: status,
      reason: normalizedReview,
    });
  }
}
