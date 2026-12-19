import { Merchant } from "@prisma/client";
import { IMerchantsRepository } from "../repositories/merchants-repository";

export interface FetchNearbyMerchantsInput {
  userLatitude: number;
  userLongitude: number;
}

export class FetchNearbyMerchantsUseCase {
  constructor(private readonly merchantsRepository: IMerchantsRepository) {}

  async execute({
    userLatitude,
    userLongitude,
  }: FetchNearbyMerchantsInput): Promise<{ merchants: Merchant[] }> {
    const merchants = await this.merchantsRepository.findManyNearby({
      latitude: userLatitude,
      longitude: userLongitude,
    });

    return { merchants };
  }
}
