import { Audit } from "@prisma/client";
import { IMerchantsRepository } from "~/modules/merchants/repositories/merchants-repository";
import { IUsersRepository } from "~/modules/users/repositories/users-repository";
import {
  AgentHasPendingAuditError,
  CannotAuditInactiveMerchantError,
  MaxDailyAuditsError,
  MaxDistanceError,
  ResourceNotFoundError,
  UserDeactivatedError,
  UserEmailNotVerifiedError,
} from "~/shared/errors/domain-errors";
import { getDistanceBetweenCoordinates } from "~/shared/geo/get-distance-between-coordinates";
import { AUDIT_POLICY_CONSTANTS } from "../domain/audit-state-machine";
import { IAuditsRepository } from "../repositories/audits-repository";

export interface CheckInInput {
  userId: string;
  merchantId: string;
  userLatitude: number;
  userLongitude: number;
}

export class CheckInUseCase {
  constructor(
    private readonly auditsRepository: IAuditsRepository,
    private readonly merchantsRepository: IMerchantsRepository,
    private readonly usersRepository: IUsersRepository,
  ) {}

  async execute({
    merchantId,
    userId,
    userLatitude,
    userLongitude,
  }: CheckInInput): Promise<{ audit: Audit }> {
    const [user, merchant] = await Promise.all([
      this.usersRepository.findById(userId),
      this.merchantsRepository.findById(merchantId),
    ]);

    if (!user || !merchant) {
      throw new ResourceNotFoundError();
    }

    if (!user.is_active) {
      throw new UserDeactivatedError();
    }

    if (!user.email_verified_at) {
      throw new UserEmailNotVerifiedError();
    }

    if (!merchant.is_active) {
      throw new CannotAuditInactiveMerchantError();
    }

    const distance = getDistanceBetweenCoordinates(
      { latitude: userLatitude, longitude: userLongitude },
      { latitude: merchant.latitude, longitude: merchant.longitude },
    );

    if (distance > AUDIT_POLICY_CONSTANTS.MAX_DISTANCE_KM) {
      throw new MaxDistanceError();
    }

    const [auditOnSameDay, pendingAudit] = await Promise.all([
      this.auditsRepository.findByAgentAndMerchantOnDate(
        userId,
        merchantId,
        new Date(),
      ),
      this.auditsRepository.findPendingByUserId(userId),
    ]);

    if (auditOnSameDay) {
      throw new MaxDailyAuditsError();
    }

    if (pendingAudit) {
      throw new AgentHasPendingAuditError();
    }

    const audit = await this.auditsRepository.create({
      merchant_id: merchant.id,
      user_id: userId,
      check_in_lat: userLatitude,
      check_in_long: userLongitude,
      merchant_lat: merchant.latitude,
      merchant_long: merchant.longitude,
    });

    return { audit };
  }
}
