import { Merchant, MerchantVerificationStatus, Prisma } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { getDistanceBetweenCoordinates } from "~/shared/geo/get-distance-between-coordinates";
import {
  IMerchantsRepository,
  NearbyMerchantsParams,
} from "./merchants-repository";

export class InMemoryMerchantsRepository implements IMerchantsRepository {
  public items: Merchant[] = [];

  async create(data: Prisma.MerchantUncheckedCreateInput): Promise<Merchant> {
    const now = new Date();
    const merchant: Merchant = {
      id: data.id ?? randomUUID(),
      name: data.name,
      address: data.address ?? null,
      tax_identification: data.tax_identification,
      latitude: data.latitude,
      longitude: data.longitude,
      is_active: data.is_active ?? true,
      verification_status: data.verification_status ?? "UNVERIFIED",
      last_decision_audit_id: data.last_decision_audit_id ?? null,
      created_at: now,
      updated_at: now,
      verified_at: data.verified_at ? new Date(data.verified_at) : null,
    };

    this.items.push(merchant);
    return merchant;
  }

  async save(merchant: Merchant): Promise<Merchant> {
    const index = this.items.findIndex((item) => item.id === merchant.id);
    if (index >= 0) {
      this.items[index] = { ...merchant, updated_at: new Date() };
      return this.items[index];
    }
    return merchant;
  }

  async findById(id: string): Promise<Merchant | null> {
    return this.items.find((item) => item.id === id) ?? null;
  }

  async findByTaxIdentification(taxId: string): Promise<Merchant | null> {
    return this.items.find((item) => item.tax_identification === taxId) ?? null;
  }

  async findManyNearby({
    latitude,
    longitude,
  }: NearbyMerchantsParams): Promise<Merchant[]> {
    return this.items
      .filter((merchant) => merchant.is_active)
      .map((merchant) => ({
        merchant,
        distance: getDistanceBetweenCoordinates(
          { latitude, longitude },
          { latitude: merchant.latitude, longitude: merchant.longitude },
        ),
      }))
      .filter(({ distance }) => distance <= 10)
      .sort((a, b) => a.distance - b.distance)
      .slice(0, 20)
      .map(({ merchant }) => merchant);
  }

  async findMany(
    query: string,
    page: number,
    isActive?: boolean,
    verificationStatus?: MerchantVerificationStatus,
  ): Promise<Merchant[]> {
    return this.filterItems(query, isActive, verificationStatus).slice(
      (page - 1) * 20,
      page * 20,
    );
  }

  async countMany(
    query: string,
    isActive?: boolean,
    verificationStatus?: MerchantVerificationStatus,
  ): Promise<number> {
    return this.filterItems(query, isActive, verificationStatus).length;
  }

  private filterItems(
    query: string,
    isActive?: boolean,
    verificationStatus?: MerchantVerificationStatus,
  ): Merchant[] {
    const trimmed = query.trim().toLowerCase();
    const digitsOnly = trimmed.replace(/\D/g, "");

    return this.items
      .filter((merchant) => {
        if (isActive !== undefined && merchant.is_active !== isActive) {
          return false;
        }
        if (
          verificationStatus !== undefined &&
          merchant.verification_status !== verificationStatus
        ) {
          return false;
        }
        if (!trimmed) return true;

        const matchesName = merchant.name.toLowerCase().includes(trimmed);
        const matchesAddress =
          merchant.address?.toLowerCase().includes(trimmed) ?? false;
        const matchesTaxId =
          digitsOnly.length > 0 &&
          merchant.tax_identification.includes(digitsOnly);

        return matchesName || matchesAddress || matchesTaxId;
      })
      .sort((a, b) => b.created_at.getTime() - a.created_at.getTime());
  }
}
