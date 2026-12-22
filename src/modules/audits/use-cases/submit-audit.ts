import { Audit } from "@prisma/client";
import dayjs from "dayjs";
import { IObjectVerifier } from "~/infra/storage/storage-provider";
import { IMerchantsRepository } from "~/modules/merchants/repositories/merchants-repository";
import { IUsersRepository } from "~/modules/users/repositories/users-repository";
import {
  EvidenceNotUploadedError,
  MaxDistanceError,
  MinimumStayTimeNotMetError,
  ResourceNotFoundError,
  UserDeactivatedError,
  UserEmailNotVerifiedError,
} from "~/shared/errors/domain-errors";
import { getDistanceBetweenCoordinates } from "~/shared/geo/get-distance-between-coordinates";
import {
  AUDIT_POLICY_CONSTANTS,
  assertAgentOwnsPendingAudit,
  validateAuditEvidenceKeys,
} from "../domain/audit-state-machine";
import { AuditRiskAnalyzer } from "../domain/risk/audit-risk-analyzer";
import { IAuditsRepository } from "../repositories/audits-repository";

export interface SubmitAuditInput {
  auditId: string;
  userId: string;
  photos: string[];
  notes?: string | null;
  userLatitude: number;
  userLongitude: number;
}

export class SubmitAuditUseCase {
  constructor(
    private readonly auditsRepository: IAuditsRepository,
    private readonly usersRepository: IUsersRepository,
    private readonly merchantsRepository: IMerchantsRepository,
    private readonly objectVerifier: IObjectVerifier,
    private readonly riskAnalyzer: AuditRiskAnalyzer,
  ) {}

  async execute({
    userId,
    auditId,
    photos,
    notes,
    userLatitude,
    userLongitude,
  }: SubmitAuditInput): Promise<{ audit: Audit }> {
    const [user, audit] = await Promise.all([
      this.usersRepository.findById(userId),
      this.auditsRepository.findById(auditId),
    ]);

    if (!user || !audit) {
      throw new ResourceNotFoundError();
    }

    if (!user.is_active) {
      throw new UserDeactivatedError();
    }

    if (!user.email_verified_at) {
      throw new UserEmailNotVerifiedError();
    }

    assertAgentOwnsPendingAudit(audit, userId, "submit");

    const validatedKeys = validateAuditEvidenceKeys(audit.id, photos);

    const stayDurationMinutes = dayjs().diff(audit.check_in_at, "minute");
    if (stayDurationMinutes < AUDIT_POLICY_CONSTANTS.MIN_STAY_MINUTES) {
      throw new MinimumStayTimeNotMetError();
    }

    const merchant = await this.merchantsRepository.findById(audit.merchant_id);
    if (!merchant) {
      throw new ResourceNotFoundError();
    }

    //agent location (check-out) x merchant location snapshot (from check-in)
    const distance = getDistanceBetweenCoordinates(
      { latitude: userLatitude, longitude: userLongitude },
      { latitude: audit.merchant_lat, longitude: audit.merchant_long },
    );

    if (distance > AUDIT_POLICY_CONSTANTS.MAX_DISTANCE_KM) {
      throw new MaxDistanceError();
    }

    const uploadedChecks = await Promise.all(
      validatedKeys.map((key) => this.objectVerifier.exists(key)),
    );
    if (uploadedChecks.some((exists) => !exists)) {
      throw new EvidenceNotUploadedError();
    }

    const normalizedNotes = notes?.trim() ? notes.trim() : null;

    const riskAssessment = await this.riskAnalyzer.analyze({
      auditId: audit.id,
      merchantId: merchant.id,
      checkInCoords: {
        latitude: audit.check_in_lat,
        longitude: audit.check_in_long,
      },
      checkOutCoords: {
        latitude: userLatitude,
        longitude: userLongitude,
      },
      stayDurationMinutes,
      notes: normalizedNotes,
      evidenceCount: validatedKeys.length,
    });

    audit.photos = validatedKeys;
    audit.status = "IN_REVIEW";
    audit.notes = normalizedNotes;
    audit.check_out_at = new Date();
    audit.check_out_lat = userLatitude;
    audit.check_out_long = userLongitude;
    audit.risk_score = riskAssessment.riskScore;
    audit.risk_flags = riskAssessment.riskFlags;

    const finishedAudit = await this.auditsRepository.save(audit);
    return { audit: finishedAudit };
  }
}
