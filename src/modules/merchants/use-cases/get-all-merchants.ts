import { Merchant, MerchantVerificationStatus } from "@prisma/client";
import { IMerchantsRepository } from "../repositories/merchants-repository";

export interface GetAllMerchantsInput {
  query: string;
  page: number;
  isActive?: boolean;
  verificationStatus?: MerchantVerificationStatus;
}

export class GetAllMerchantsUseCase {
  constructor(private readonly merchantsRepository: IMerchantsRepository) {}

  async execute({
    query,
    page,
    isActive,
    verificationStatus,
  }: GetAllMerchantsInput): Promise<{
    merchants: Merchant[];
    totalCount: number;
  }> {
    const [merchants, totalCount] = await Promise.all([
      this.merchantsRepository.findMany(
        query,
        page,
        isActive,
        verificationStatus,
      ),
      this.merchantsRepository.countMany(query, isActive, verificationStatus),
    ]);

    return { merchants, totalCount };
  }
}
