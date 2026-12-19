import { Audit, AuditDecisionLog, Role } from "@prisma/client";
import { IReadUrlSigner } from "~/infra/storage/storage-provider";
import { ResourceNotFoundError } from "~/shared/errors/domain-errors";
import { assertCanViewAuditDetails } from "../domain/audit-state-machine";
import { IAuditsRepository } from "../repositories/audits-repository";

export interface GetAuditDetailsInput {
  auditId: string;
  userId: string;
  userRole: Role;
}

export interface AuditDetailsResult extends Audit {
  photo_urls: string[];
  decision_logs: AuditDecisionLog[];
}

export class GetAuditDetailsUseCase {
  constructor(
    private readonly auditsRepository: IAuditsRepository,
    private readonly readUrlSigner: IReadUrlSigner,
  ) {}

  async execute({
    auditId,
    userId,
    userRole,
  }: GetAuditDetailsInput): Promise<{ audit: AuditDetailsResult }> {
    const audit = await this.auditsRepository.findById(auditId);

    if (!audit) {
      throw new ResourceNotFoundError();
    }

    assertCanViewAuditDetails(audit, userId, userRole);

    const [photoUrls, decisionLogs] = await Promise.all([
      Promise.all(
        audit.photos.map((key) => this.readUrlSigner.generateReadUrl(key)),
      ),
      this.auditsRepository.findDecisionLogsByAuditId(audit.id),
    ]);

    return {
      audit: {
        ...audit,
        photo_urls: photoUrls,
        decision_logs: decisionLogs,
      },
    };
  }
}
