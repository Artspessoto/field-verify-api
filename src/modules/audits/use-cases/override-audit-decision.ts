import { Audit, AuditDecisionLog } from "@prisma/client";
import { ResourceNotFoundError } from "~/shared/errors/domain-errors";
import {
  assertCanOverrideAudit,
  DecisionStatus,
} from "../domain/audit-state-machine";
import { IAuditsRepository } from "../repositories/audits-repository";

export interface OverrideAuditDecisionInput {
  supervisorId: string;
  auditId: string;
  newStatus: DecisionStatus;
  justification: string;
}

export class OverrideAuditDecisionUseCase {
  constructor(private readonly auditsRepository: IAuditsRepository) {}

  async execute({
    auditId,
    supervisorId,
    newStatus,
    justification,
  }: OverrideAuditDecisionInput): Promise<{
    audit: Audit;
    decisionLog: AuditDecisionLog;
  }> {
    const audit = await this.auditsRepository.findById(auditId);

    if (!audit) {
      throw new ResourceNotFoundError();
    }

    assertCanOverrideAudit(audit, supervisorId, newStatus);

    const previousStatus = audit.status;
    const normalizedJustification = justification.trim();

    audit.status = newStatus;
    audit.supervisor_id = supervisorId;
    audit.supervisor_review = normalizedJustification;
    audit.validated_at = new Date();

    return this.auditsRepository.recordDecisionAtomically({
      audit,
      actorId: supervisorId,
      previousStatus,
      newStatus,
      reason: normalizedJustification,
    });
  }
}
