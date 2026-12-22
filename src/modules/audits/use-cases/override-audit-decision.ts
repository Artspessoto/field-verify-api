import { Audit, AuditDecisionLog } from "@prisma/client";
import { IMerchantsRepository } from "~/modules/merchants/repositories/merchants-repository";
import { IUsersRepository } from "~/modules/users/repositories/users-repository";
import {
  ResourceNotFoundError,
  UserDeactivatedError,
} from "~/shared/errors/domain-errors";
import {
  assertAuditMatchesMerchantLocation,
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
  constructor(
    private readonly auditsRepository: IAuditsRepository,
    private readonly merchantsRepository: IMerchantsRepository,
    private readonly usersRepository: IUsersRepository,
  ) {}

  async execute({
    auditId,
    supervisorId,
    newStatus,
    justification,
  }: OverrideAuditDecisionInput): Promise<{
    audit: Audit;
    decisionLog: AuditDecisionLog;
  }> {
    const [supervisor, audit] = await Promise.all([
      this.usersRepository.findById(supervisorId),
      this.auditsRepository.findById(auditId),
    ]);

    if (!supervisor || !audit) {
      throw new ResourceNotFoundError();
    }

    if (!supervisor.is_active) {
      throw new UserDeactivatedError();
    }

    assertCanOverrideAudit(audit, supervisorId, newStatus);

    const merchant = await this.merchantsRepository.findById(audit.merchant_id);
    if (!merchant) {
      throw new ResourceNotFoundError();
    }

    assertAuditMatchesMerchantLocation(audit, merchant, newStatus);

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
