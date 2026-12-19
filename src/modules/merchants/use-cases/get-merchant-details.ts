import { Merchant } from "@prisma/client";
import { ResourceNotFoundError } from "~/shared/errors/domain-errors";
import { IMerchantsRepository } from "../repositories/merchants-repository";

export class GetMerchantDetailsUseCase {
  constructor(private readonly merchantsRepository: IMerchantsRepository) {}

  async execute({
    merchantId,
  }: {
    merchantId: string;
  }): Promise<{ merchant: Merchant }> {
    const merchant = await this.merchantsRepository.findById(merchantId);

    if (!merchant) {
      throw new ResourceNotFoundError();
    }

    return { merchant };
  }
}
