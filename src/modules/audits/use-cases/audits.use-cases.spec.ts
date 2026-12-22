import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestContainer, TestContainerContext } from "~/app/container";
import {
  AgentHasPendingAuditError,
  AuditAlreadySubmittedError,
  AuditNotEvaluatedError,
  CannotAuditInactiveMerchantError,
  EvidenceNotUploadedError,
  InvalidAuditStateError,
  InvalidEvidenceKeyError,
  MaxDailyAuditsError,
  MaxDistanceError,
  MinimumPhotosRequiredError,
  MinimumStayTimeNotMetError,
  SameAuditStatusError,
  SelfEvaluationNotAllowedError,
  StaleMerchantLocationError,
  SupervisorReviewRequiredError,
  UnauthorizedAuditAccessError,
  UserDeactivatedError,
  UserEmailNotVerifiedError,
} from "~/shared/errors/domain-errors";

const MERCHANT_COORDS = { latitude: -23.561414, longitude: -46.655881 };

describe("Audits Module Use Cases", () => {
  let ctx: TestContainerContext;
  let agentId: string;
  let supervisorId: string;
  let merchantId: string;

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-15T14:00:00.000Z"));

    ctx = createTestContainer();

    const { user: agent } = await ctx.container.users.registerUser.execute({
      name: "Field Agent",
      email: "agent@fieldverify.com",
      document: "52998224725",
      password: "StrongPassword123",
    });
    agent.email_verified_at = new Date();
    await ctx.usersRepository.save(agent);
    agentId = agent.id;

    const { user: supervisor } =
      await ctx.container.users.registerSupervisor.execute({
        name: "Supervisor",
        email: "supervisor@fieldverify.com",
        document: "11144477735",
        password: "StrongPassword123",
      });
    supervisorId = supervisor.id;

    const { merchant } = await ctx.container.merchants.registerMerchant.execute(
      {
        name: "Bistro Paulista",
        address: "Av Paulista, 1000",
        tax_identification: "11222333000181",
        ...MERCHANT_COORDS,
      },
    );
    merchantId = merchant.id;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe("CheckInUseCase", () => {
    it("allows verified active agent to check-in within 100m", async () => {
      const { audit } = await ctx.container.audits.checkIn.execute({
        userId: agentId,
        merchantId,
        userLatitude: MERCHANT_COORDS.latitude,
        userLongitude: MERCHANT_COORDS.longitude,
      });

      expect(audit.status).toBe("PENDING");
    });

    it("enforces distance (100m), verified email, active user, active merchant, daily limit and single pending audit", async () => {
      await expect(
        ctx.container.audits.checkIn.execute({
          userId: agentId,
          merchantId,
          userLatitude: -23.57,
          userLongitude: -46.66,
        }),
      ).rejects.toBeInstanceOf(MaxDistanceError);

      // Pending audit block
      const { audit } = await ctx.container.audits.checkIn.execute({
        userId: agentId,
        merchantId,
        userLatitude: MERCHANT_COORDS.latitude,
        userLongitude: MERCHANT_COORDS.longitude,
      });

      const { merchant: merchant2 } =
        await ctx.container.merchants.registerMerchant.execute({
          name: "Merchant Two",
          address: null,
          tax_identification: "45997418000153",
          ...MERCHANT_COORDS,
        });

      await expect(
        ctx.container.audits.checkIn.execute({
          userId: agentId,
          merchantId: merchant2.id,
          userLatitude: MERCHANT_COORDS.latitude,
          userLongitude: MERCHANT_COORDS.longitude,
        }),
      ).rejects.toBeInstanceOf(AgentHasPendingAuditError);

      // Complete first audit, then test daily limit on same merchant
      audit.status = "IN_REVIEW";
      await ctx.auditsRepository.save(audit);

      await expect(
        ctx.container.audits.checkIn.execute({
          userId: agentId,
          merchantId,
          userLatitude: MERCHANT_COORDS.latitude,
          userLongitude: MERCHANT_COORDS.longitude,
        }),
      ).rejects.toBeInstanceOf(MaxDailyAuditsError);

      // Inactive merchant
      merchant2.is_active = false;
      await ctx.merchantsRepository.save(merchant2);

      await expect(
        ctx.container.audits.checkIn.execute({
          userId: agentId,
          merchantId: merchant2.id,
          userLatitude: MERCHANT_COORDS.latitude,
          userLongitude: MERCHANT_COORDS.longitude,
        }),
      ).rejects.toBeInstanceOf(CannotAuditInactiveMerchantError);

      // Unverified and deactivated agent
      const agent = (await ctx.usersRepository.findById(agentId))!;
      agent.email_verified_at = null;
      await ctx.usersRepository.save(agent);

      await expect(
        ctx.container.audits.checkIn.execute({
          userId: agentId,
          merchantId,
          userLatitude: MERCHANT_COORDS.latitude,
          userLongitude: MERCHANT_COORDS.longitude,
        }),
      ).rejects.toBeInstanceOf(UserEmailNotVerifiedError);

      agent.is_active = false;
      await ctx.usersRepository.save(agent);

      await expect(
        ctx.container.audits.checkIn.execute({
          userId: agentId,
          merchantId,
          userLatitude: MERCHANT_COORDS.latitude,
          userLongitude: MERCHANT_COORDS.longitude,
        }),
      ).rejects.toBeInstanceOf(UserDeactivatedError);
    });
  });

  describe("Upload, Submit, Risk Scoring, Details, Evaluate & Override", () => {
    it("runs full anti-fraud lifecycle with sanitized keys, storage verification, risk analysis, presigned read URLs, and immutable decision logs", async () => {
      const { audit } = await ctx.container.audits.checkIn.execute({
        userId: agentId,
        merchantId,
        userLatitude: MERCHANT_COORDS.latitude,
        userLongitude: MERCHANT_COORDS.longitude,
      });

      // Upload URL generation sanitizes traversal characters and consecutive dots
      const { uploads } = await ctx.container.audits.generateUploadUrls.execute(
        {
          userId: agentId,
          auditId: audit.id,
          files: [
            { fileName: "../../frontage..1.jpg", contentType: "image/jpeg" },
            { fileName: "interior.png", contentType: "image/png" },
            { fileName: "...webp", contentType: "image/webp" },
          ],
        },
      );

      expect(uploads).toHaveLength(3);
      for (const upload of uploads) {
        expect(upload.objectKey.startsWith(`audits/${audit.id}/`)).toBe(true);
        expect(upload.objectKey).not.toContain("..");
      }

      const photoKeys = uploads.map((u) => u.objectKey);

      // Blocks duplicate photos
      await expect(
        ctx.container.audits.submitAudit.execute({
          auditId: audit.id,
          userId: agentId,
          photos: [photoKeys[0], photoKeys[0], photoKeys[0]],
          userLatitude: MERCHANT_COORDS.latitude,
          userLongitude: MERCHANT_COORDS.longitude,
        }),
      ).rejects.toBeInstanceOf(MinimumPhotosRequiredError);

      // Blocks foreign or crafted keys
      await expect(
        ctx.container.audits.submitAudit.execute({
          auditId: audit.id,
          userId: agentId,
          photos: [
            "audits/other-audit/a.jpg",
            "audits/other-audit/b.jpg",
            "audits/other-audit/c.jpg",
          ],
          userLatitude: MERCHANT_COORDS.latitude,
          userLongitude: MERCHANT_COORDS.longitude,
        }),
      ).rejects.toBeInstanceOf(InvalidEvidenceKeyError);

      // Blocks submission before 20 minutes
      vi.advanceTimersByTime(10 * 60 * 1000);
      await expect(
        ctx.container.audits.submitAudit.execute({
          auditId: audit.id,
          userId: agentId,
          photos: photoKeys,
          userLatitude: MERCHANT_COORDS.latitude,
          userLongitude: MERCHANT_COORDS.longitude,
        }),
      ).rejects.toBeInstanceOf(MinimumStayTimeNotMetError);

      // Advance past 20 min, but photos are not uploaded in storage yet
      vi.advanceTimersByTime(11 * 60 * 1000);
      await expect(
        ctx.container.audits.submitAudit.execute({
          auditId: audit.id,
          userId: agentId,
          photos: photoKeys,
          userLatitude: MERCHANT_COORDS.latitude,
          userLongitude: MERCHANT_COORDS.longitude,
        }),
      ).rejects.toBeInstanceOf(EvidenceNotUploadedError);

      // Simulate client PUT upload to private S3 bucket
      for (const key of photoKeys) {
        ctx.storageProvider.markUploaded(key);
      }

      // Submit at 21 min with no notes -> triggers BORDERLINE_STAY_WITHOUT_NOTES (+25)
      const { audit: submitted } =
        await ctx.container.audits.submitAudit.execute({
          auditId: audit.id,
          userId: agentId,
          photos: photoKeys,
          userLatitude: MERCHANT_COORDS.latitude,
          userLongitude: MERCHANT_COORDS.longitude,
        });

      expect(submitted.status).toBe("IN_REVIEW");
      expect(submitted.risk_score).toBe(25);
      expect(submitted.risk_flags).toEqual(["BORDERLINE_STAY_WITHOUT_NOTES"]);

      // Re-submit blocked
      await expect(
        ctx.container.audits.submitAudit.execute({
          auditId: audit.id,
          userId: agentId,
          photos: photoKeys,
          userLatitude: MERCHANT_COORDS.latitude,
          userLongitude: MERCHANT_COORDS.longitude,
        }),
      ).rejects.toBeInstanceOf(AuditAlreadySubmittedError);

      // Upload URL blocked once no longer PENDING
      await expect(
        ctx.container.audits.generateUploadUrls.execute({
          userId: agentId,
          auditId: audit.id,
          files: [{ fileName: "a.jpg", contentType: "image/jpeg" }],
        }),
      ).rejects.toBeInstanceOf(InvalidAuditStateError);

      // Segregation of duties: agent cannot evaluate own audit
      await expect(
        ctx.container.audits.evaluateAudit.execute({
          auditId: audit.id,
          supervisorId: agentId,
          status: "APPROVED",
        }),
      ).rejects.toBeInstanceOf(SelfEvaluationNotAllowedError);

      // Rejection requires written review
      await expect(
        ctx.container.audits.evaluateAudit.execute({
          auditId: audit.id,
          supervisorId,
          status: "FRAUD_SUSPECT",
          supervisorReview: "short",
        }),
      ).rejects.toBeInstanceOf(SupervisorReviewRequiredError);

      // Cannot override before evaluation
      await expect(
        ctx.container.audits.overrideAuditDecision.execute({
          auditId: audit.id,
          supervisorId,
          newStatus: "APPROVED",
          justification: "Trying to override prematurely.",
        }),
      ).rejects.toBeInstanceOf(AuditNotEvaluatedError);

      // Supervisor evaluates as FRAUD_SUSPECT
      const evalResult = await ctx.container.audits.evaluateAudit.execute({
        auditId: audit.id,
        supervisorId,
        status: "FRAUD_SUSPECT",
        supervisorReview: "Storefront signage does not match registered CNPJ.",
      });
      expect(evalResult.audit.status).toBe("FRAUD_SUSPECT");
      expect(evalResult.decisionLog.previous_status).toBe("IN_REVIEW");
      expect(evalResult.decisionLog.new_status).toBe("FRAUD_SUSPECT");

      // Cannot override to same status
      await expect(
        ctx.container.audits.overrideAuditDecision.execute({
          auditId: audit.id,
          supervisorId,
          newStatus: "FRAUD_SUSPECT",
          justification: "Redundant status transition should fail.",
        }),
      ).rejects.toBeInstanceOf(SameAuditStatusError);

      // Supervisor overrides to APPROVED after receiving secondary proof
      const overrideResult =
        await ctx.container.audits.overrideAuditDecision.execute({
          auditId: audit.id,
          supervisorId,
          newStatus: "APPROVED",
          justification: "Verified trade name change with municipal permit.",
        });
      expect(overrideResult.audit.status).toBe("APPROVED");
      expect(overrideResult.decisionLog.previous_status).toBe("FRAUD_SUSPECT");

      // Details include presigned read URLs + both immutable decision logs
      const details = await ctx.container.audits.getAuditDetails.execute({
        auditId: audit.id,
        userId: supervisorId,
        userRole: "ADMIN",
      });
      expect(details.audit.photo_urls).toHaveLength(3);
      expect(details.audit.decision_logs).toHaveLength(2);

      // Another agent cannot view this audit
      await expect(
        ctx.container.audits.getAuditDetails.execute({
          auditId: audit.id,
          userId: "another-agent-id",
          userRole: "AGENT",
        }),
      ).rejects.toBeInstanceOf(UnauthorizedAuditAccessError);

      // Risk-filtered search & history
      const highRisk = await ctx.container.audits.searchAudits.execute({
        page: 1,
        minRiskScore: 20,
      });
      expect(highRisk.totalCount).toBe(1);

      const history = await ctx.container.audits.fetchAgentHistory.execute({
        userId: agentId,
        page: 1,
      });
      expect(history.totalCount).toBe(1);
    });

    it("uses check-in merchant coordinate snapshot on submit and blocks approving audits with stale merchant coordinates", async () => {
      const { audit } = await ctx.container.audits.checkIn.execute({
        userId: agentId,
        merchantId,
        userLatitude: MERCHANT_COORDS.latitude,
        userLongitude: MERCHANT_COORDS.longitude,
      });

      expect(audit.merchant_lat).toBe(MERCHANT_COORDS.latitude);
      expect(audit.merchant_long).toBe(MERCHANT_COORDS.longitude);

      const { uploads } = await ctx.container.audits.generateUploadUrls.execute(
        {
          userId: agentId,
          auditId: audit.id,
          files: [
            { fileName: "a.jpg", contentType: "image/jpeg" },
            { fileName: "b.jpg", contentType: "image/jpeg" },
            { fileName: "c.jpg", contentType: "image/jpeg" },
          ],
        },
      );
      const photoKeys = uploads.map((u) => u.objectKey);
      for (const key of photoKeys) {
        ctx.storageProvider.markUploaded(key);
      }

      // Admin changes merchant location while the field visit is in progress
      const newCoords = { latitude: -23.58, longitude: -46.68 };
      await ctx.container.merchants.updateMerchantInfo.execute({
        id: merchantId,
        address: "Rua Nova, 500",
        latitude: newCoords.latitude,
        longitude: newCoords.longitude,
      });

      vi.advanceTimersByTime(25 * 60 * 1000);

      // Agent checking out at the NEW coordinates fails against the check-in snapshot
      await expect(
        ctx.container.audits.submitAudit.execute({
          auditId: audit.id,
          userId: agentId,
          photos: photoKeys,
          notes: "Checked location thoroughly.",
          userLatitude: newCoords.latitude,
          userLongitude: newCoords.longitude,
        }),
      ).rejects.toBeInstanceOf(MaxDistanceError);

      // Agent checking out at the original snapshotted location succeeds
      const { audit: submitted } =
        await ctx.container.audits.submitAudit.execute({
          auditId: audit.id,
          userId: agentId,
          photos: photoKeys,
          notes: "Checked original location thoroughly.",
          userLatitude: MERCHANT_COORDS.latitude,
          userLongitude: MERCHANT_COORDS.longitude,
        });
      expect(submitted.status).toBe("IN_REVIEW");

      // Approving an audit whose merchant coordinates have since changed is blocked
      await expect(
        ctx.container.audits.evaluateAudit.execute({
          auditId: audit.id,
          supervisorId,
          status: "APPROVED",
          supervisorReview: "Trying to approve stale address audit.",
        }),
      ).rejects.toBeInstanceOf(StaleMerchantLocationError);

      // Rejecting or flagging as fraud is still allowed
      const { audit: rejected } =
        await ctx.container.audits.evaluateAudit.execute({
          auditId: audit.id,
          supervisorId,
          status: "REJECTED",
          supervisorReview: "Merchant relocated before review completed.",
        });
      expect(rejected.status).toBe("REJECTED");

      // Overriding a stale-location audit to APPROVED is also blocked
      await expect(
        ctx.container.audits.overrideAuditDecision.execute({
          auditId: audit.id,
          supervisorId,
          newStatus: "APPROVED",
          justification: "Attempt to override stale audit to approved.",
        }),
      ).rejects.toBeInstanceOf(StaleMerchantLocationError);

      // Deactivated supervisor cannot evaluate or override decisions
      const supervisor = (await ctx.usersRepository.findById(supervisorId))!;
      supervisor.is_active = false;
      await ctx.usersRepository.save(supervisor);

      await expect(
        ctx.container.audits.overrideAuditDecision.execute({
          auditId: audit.id,
          supervisorId,
          newStatus: "FRAUD_SUSPECT",
          justification: "Deactivated supervisor attempt.",
        }),
      ).rejects.toBeInstanceOf(UserDeactivatedError);
    });
  });
});
