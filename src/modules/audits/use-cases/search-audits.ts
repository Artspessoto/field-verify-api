import { Audit, AuditStatus } from "@prisma/client";
import { IAuditsRepository } from "../repositories/audits-repository";

export interface SearchAuditsInput {
  page: number;
  status?: AuditStatus;
  minRiskScore?: number;
}

export class SearchAuditsUseCase {
  constructor(private readonly auditsRepository: IAuditsRepository) {}

  async execute({
    page,
    status,
    minRiskScore,
  }: SearchAuditsInput): Promise<{ audits: Audit[]; totalCount: number }> {
    const [audits, totalCount] = await Promise.all([
      this.auditsRepository.findMany({ page, status, minRiskScore }),
      this.auditsRepository.countMany({ status, minRiskScore }),
    ]);

    return { audits, totalCount };
  }
}
