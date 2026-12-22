import { Merchant } from "@prisma/client";
import {
  IncompleteAddressUpdateError,
  ResourceNotFoundError,
} from "~/shared/errors/domain-errors";
import { IMerchantsRepository } from "../repositories/merchants-repository";

export interface UpdateMerchantInfoInput {
  id: string;
  name?: string;
  address?: string | null;
  latitude?: number;
  longitude?: number;
  isActive?: boolean;
}

export class UpdateMerchantInfoUseCase {
  constructor(private readonly merchantsRepository: IMerchantsRepository) {}

  async execute({
    id,
    name,
    address,
    latitude,
    longitude,
    isActive,
  }: UpdateMerchantInfoInput): Promise<{ merchant: Merchant }> {
    const merchant = await this.merchantsRepository.findById(id);

    if (!merchant) {
      throw new ResourceNotFoundError();
    }

    const hasLat = latitude !== undefined;
    const hasLng = longitude !== undefined;

    if (hasLat !== hasLng) {
      throw new IncompleteAddressUpdateError(
        "Latitude and longitude must be provided together.",
      );
    }

    if (address !== undefined && (!hasLat || !hasLng)) {
      throw new IncompleteAddressUpdateError();
    }

    const locationChanged =
      (address !== undefined && address !== merchant.address) ||
      (latitude !== undefined && latitude !== merchant.latitude) ||
      (longitude !== undefined && longitude !== merchant.longitude);

    if (name !== undefined) merchant.name = name.trim();
    if (address !== undefined) merchant.address = address;
    if (latitude !== undefined) merchant.latitude = latitude;
    if (longitude !== undefined) merchant.longitude = longitude;
    if (isActive !== undefined) merchant.is_active = isActive;

    if (locationChanged && merchant.verification_status !== "FRAUD_SUSPECT") {
      merchant.verification_status = "UNVERIFIED";
      merchant.verified_at = null;
      merchant.last_decision_audit_id = null;
    }

    const updatedMerchant = await this.merchantsRepository.save(merchant);
    return { merchant: updatedMerchant };
  }
}
