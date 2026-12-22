import { z } from "zod";

export const allAuditStatusesEnum = z.enum([
  "PENDING",
  "IN_REVIEW",
  "APPROVED",
  "REJECTED",
  "FRAUD_SUSPECT",
]);

export const decisionStatusEnum = z.enum(
  ["APPROVED", "REJECTED", "FRAUD_SUSPECT"],
  {
    message: "Status must be APPROVED, REJECTED, or FRAUD_SUSPECT.",
  },
);

export const auditDecisionLogSchema = z.object({
  id: z.uuid(),
  audit_id: z.uuid(),
  actor_id: z.uuid(),
  previous_status: allAuditStatusesEnum,
  new_status: allAuditStatusesEnum,
  reason: z.string().nullable(),
  created_at: z.coerce.date(),
});

export const auditResponseSchema = z.object({
  id: z.uuid(),
  merchant_id: z.uuid(),
  user_id: z.uuid(),
  supervisor_id: z.uuid().nullable(),
  status: allAuditStatusesEnum,
  photos: z.array(z.string()),
  notes: z.string().nullable(),
  supervisor_review: z.string().nullable(),
  risk_score: z.number().int().min(0).max(100),
  risk_flags: z.array(z.string()),
  check_in_lat: z.number(),
  check_in_long: z.number(),
  merchant_lat: z.number(),
  merchant_long: z.number(),
  check_out_lat: z.number().nullable(),
  check_out_long: z.number().nullable(),
  check_in_at: z.coerce.date(),
  check_out_at: z.coerce.date().nullable(),
  validated_at: z.coerce.date().nullable(),
  updated_at: z.coerce.date(),
});

export const auditDetailsResponseSchema = auditResponseSchema.extend({
  photo_urls: z.array(z.url()),
  decision_logs: z.array(auditDecisionLogSchema),
});

export const createCheckInBodySchema = z.object({
  latitude: z.number().refine((val) => Math.abs(val) <= 90, "Invalid latitude"),
  longitude: z
    .number()
    .refine((val) => Math.abs(val) <= 180, "Invalid longitude"),
});

export const checkInParamsSchema = z.object({
  merchant_id: z.uuid("Invalid merchant ID format. It must be a valid UUID."),
});

export const auditParamsSchema = z.object({
  audit_id: z.uuid("Invalid audit ID format. It must be a valid UUID."),
});

export const evaluateAuditBodySchema = z
  .object({
    status: decisionStatusEnum,
    supervisor_review: z.string().trim().max(1000).optional(),
  })
  .refine(
    (data) => {
      if (data.status === "REJECTED" || data.status === "FRAUD_SUSPECT") {
        return (
          typeof data.supervisor_review === "string" &&
          data.supervisor_review.length >= 10
        );
      }
      return true;
    },
    {
      message:
        "A justification of at least 10 characters is required when rejecting or flagging as fraud suspect.",
      path: ["supervisor_review"],
    },
  );

export const overrideAuditBodySchema = z.object({
  new_status: decisionStatusEnum,
  justification: z
    .string()
    .trim()
    .min(10, "A justification of at least 10 characters is required.")
    .max(1000),
});

export const uploadPhotosBodySchema = z.object({
  files: z
    .array(
      z.object({
        fileName: z.string().trim().min(1).max(120),
        contentType: z
          .string()
          .regex(
            /^image\/(jpeg|jpg|png|webp|heic)$/i,
            "Only JPEG, PNG, WEBP, or HEIC images are allowed.",
          ),
      }),
    )
    .min(3, "You must request upload URLs for at least 3 photos.")
    .max(10, "You can request at most 10 upload URLs per batch."),
});

export const submitAuditBodySchema = z.object({
  photos: z
    .array(z.string().trim().min(1))
    .min(
      3,
      "You must provide at least 3 photo object keys to complete the audit.",
    )
    .max(10, "You can submit at most 10 photo object keys."),
  notes: z.string().trim().max(2000).nullish(),
  latitude: z.number().refine((val) => Math.abs(val) <= 90, "Invalid latitude"),
  longitude: z
    .number()
    .refine((val) => Math.abs(val) <= 180, "Invalid longitude"),
});

export const agentAuditsHistoryQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
});

export const searchAuditsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  status: allAuditStatusesEnum.optional(),
  min_risk_score: z.coerce.number().int().min(0).max(100).optional(),
});
