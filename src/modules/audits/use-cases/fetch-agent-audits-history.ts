import { Audit } from "@prisma/client";
import { IAuditsRepository } from "../repositories/audits-repository";

export interface FetchAgentAuditsHistoryInput {
  userId: string;
  page: number;
}

export class FetchAgentAuditsHistoryUseCase {
  constructor(private readonly auditsRepository: IAuditsRepository) {}

  async execute({ userId, page }: FetchAgentAuditsHistoryInput): Promise<{
    audits: Audit[];
    totalCount: number;
  }> {
    const [audits, totalCount] = await Promise.all([
      this.auditsRepository.findManyByUserId(userId, page),
      this.auditsRepository.countManyByUserId(userId),
    ]);

    return { audits, totalCount };
  }
}
