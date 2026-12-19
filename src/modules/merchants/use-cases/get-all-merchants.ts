import { Merchant } from "@prisma/client";
import { IMerchantsRepository } from "../repositories/merchants-repository";

export interface GetAllMerchantsInput {
  query: string;
  page: number;
  isActive?: boolean;
}

export class GetAllMerchantsUseCase {
  constructor(private readonly merchantsRepository: IMerchantsRepository) {}

  async execute({ query, page, isActive }: GetAllMerchantsInput): Promise<{
    merchants: Merchant[];
    totalCount: number;
  }> {
    const [merchants, totalCount] = await Promise.all([
      this.merchantsRepository.findMany(query, page, isActive),
      this.merchantsRepository.countMany(query, isActive),
    ]);

    return { merchants, totalCount };
  }
}
