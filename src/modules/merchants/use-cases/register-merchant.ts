import { Merchant } from "@prisma/client";
import { MerchantAlreadyExistsError } from "~/shared/errors/domain-errors";
import { IMerchantsRepository } from "../repositories/merchants-repository";

export interface RegisterMerchantInput {
  name: string;
  address: string | null;
  tax_identification: string;
  latitude: number;
  longitude: number;
}

export class RegisterMerchantUseCase {
  constructor(private readonly merchantsRepository: IMerchantsRepository) {}

  async execute(data: RegisterMerchantInput): Promise<{ merchant: Merchant }> {
    const cleanTaxId = data.tax_identification.replace(/\D/g, "");

    const existing =
      await this.merchantsRepository.findByTaxIdentification(cleanTaxId);
    if (existing) {
      throw new MerchantAlreadyExistsError();
    }

    const merchant = await this.merchantsRepository.create({
      name: data.name.trim(),
      address: data.address,
      tax_identification: cleanTaxId,
      latitude: data.latitude,
      longitude: data.longitude,
    });

    return { merchant };
  }
}
