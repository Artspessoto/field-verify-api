import { Merchant, MerchantVerificationStatus, Prisma } from "@prisma/client";
import { prisma } from "~/infra/database/prisma";
import {
  IMerchantsRepository,
  NearbyMerchantsParams,
} from "./merchants-repository";

const NEARBY_RADIUS_KM = 10;
const KM_PER_DEGREE_LAT = 111.32;

export class PrismaMerchantsRepository implements IMerchantsRepository {
  async create(data: Prisma.MerchantUncheckedCreateInput): Promise<Merchant> {
    return prisma.merchant.create({ data });
  }

  async save(merchant: Merchant): Promise<Merchant> {
    return prisma.merchant.update({
      where: { id: merchant.id },
      data: {
        name: merchant.name,
        address: merchant.address,
        latitude: merchant.latitude,
        longitude: merchant.longitude,
        is_active: merchant.is_active,
        verification_status: merchant.verification_status,
        verified_at: merchant.verified_at,
        last_decision_audit_id: merchant.last_decision_audit_id,
      },
    });
  }

  async findById(id: string): Promise<Merchant | null> {
    return prisma.merchant.findUnique({ where: { id } });
  }

  async findByTaxIdentification(taxId: string): Promise<Merchant | null> {
    return prisma.merchant.findUnique({
      where: { tax_identification: taxId },
    });
  }

  async findManyNearby({
    latitude,
    longitude,
  }: NearbyMerchantsParams): Promise<Merchant[]> {
    //bounding box pre-filter so PostgreSQL can leverage @@index([latitude, longitude])
    const latDelta = NEARBY_RADIUS_KM / KM_PER_DEGREE_LAT;
    const cosLat = Math.max(Math.cos((latitude * Math.PI) / 180), 0.01);
    const lonDelta = NEARBY_RADIUS_KM / (KM_PER_DEGREE_LAT * cosLat);

    const minLat = latitude - latDelta;
    const maxLat = latitude + latDelta;
    const minLon = longitude - lonDelta;
    const maxLon = longitude + lonDelta;

    return prisma.$queryRaw<Merchant[]>`
      SELECT
        id,
        name,
        address,
        tax_identification,
        latitude,
        longitude,
        verification_status,
        last_decision_audit_id,
        created_at,
        updated_at,
        verified_at,
        is_active
      FROM (
        SELECT
          id,
          name,
          address,
          tax_identification,
          latitude,
          longitude,
          verification_status,
          last_decision_audit_id,
          created_at,
          updated_at,
          verified_at,
          is_active,
          (
            6371 * acos(
              LEAST(
                1.0,
                GREATEST(
                  -1.0,
                  cos(radians(${latitude})) * cos(radians(latitude)) * cos(radians(longitude) - radians(${longitude}))
                  + sin(radians(${latitude})) * sin(radians(latitude))
                )
              )
            )
          ) AS distance_km
        FROM merchants
        WHERE is_active = true
          AND latitude BETWEEN ${minLat} AND ${maxLat}
          AND longitude BETWEEN ${minLon} AND ${maxLon}
      ) AS nearby
      WHERE distance_km <= ${NEARBY_RADIUS_KM}
      ORDER BY distance_km ASC
      LIMIT 20
    `;
  }

  async findMany(
    query: string,
    page: number,
    isActive?: boolean,
    verificationStatus?: MerchantVerificationStatus,
  ): Promise<Merchant[]> {
    return prisma.merchant.findMany({
      where: this.buildSearchWhere(query, isActive, verificationStatus),
      orderBy: { created_at: "desc" },
      take: 20,
      skip: (page - 1) * 20,
    });
  }

  async countMany(
    query: string,
    isActive?: boolean,
    verificationStatus?: MerchantVerificationStatus,
  ): Promise<number> {
    return prisma.merchant.count({
      where: this.buildSearchWhere(query, isActive, verificationStatus),
    });
  }

  private buildSearchWhere(
    query: string,
    isActive?: boolean,
    verificationStatus?: MerchantVerificationStatus,
  ): Prisma.MerchantWhereInput {
    const trimmed = query.trim();
    const digitsOnly = trimmed.replace(/\D/g, "");

    const orFilters: Prisma.MerchantWhereInput[] = [];
    if (trimmed) {
      orFilters.push(
        { name: { contains: trimmed, mode: "insensitive" } },
        { address: { contains: trimmed, mode: "insensitive" } },
      );
    }
    if (digitsOnly) {
      orFilters.push({ tax_identification: { contains: digitsOnly } });
    }

    return {
      is_active: isActive,
      verification_status: verificationStatus,
      OR: orFilters.length > 0 ? orFilters : undefined,
    };
  }
}
