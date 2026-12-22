import { Merchant, MerchantVerificationStatus, Prisma } from "@prisma/client";

export interface NearbyMerchantsParams {
  latitude: number;
  longitude: number;
}

export interface IMerchantsRepository {
  create(data: Prisma.MerchantUncheckedCreateInput): Promise<Merchant>;
  save(merchant: Merchant): Promise<Merchant>;
  findById(id: string): Promise<Merchant | null>;
  findByTaxIdentification(taxId: string): Promise<Merchant | null>;
  findManyNearby(params: NearbyMerchantsParams): Promise<Merchant[]>;
  findMany(
    query: string,
    page: number,
    isActive?: boolean,
    verificationStatus?: MerchantVerificationStatus,
  ): Promise<Merchant[]>;
  countMany(
    query: string,
    isActive?: boolean,
    verificationStatus?: MerchantVerificationStatus,
  ): Promise<number>;
}
