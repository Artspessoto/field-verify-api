import { cnpj } from "cpf-cnpj-validator";
import { z } from "zod";

export const allVerificationStatusEnum = z.enum([
  "UNVERIFIED",
  "VERIFIED",
  "REJECTED",
  "FRAUD_SUSPECT",
]);

export const merchantSchema = z.object({
  name: z.string().trim().min(3, "Name must contain at least 3 characters."),
  address: z.string().trim().nullable().default(null),
  latitude: z.number().refine((val) => Math.abs(val) <= 90, "Invalid latitude"),
  longitude: z
    .number()
    .refine((val) => Math.abs(val) <= 180, "Invalid longitude"),
  tax_identification: z.string().refine(
    (doc) => {
      const cleanDoc = doc.replace(/\D/g, "");
      return cnpj.isValid(cleanDoc);
    },
    { message: "Invalid CNPJ format." },
  ),
});

export const merchantResponseSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  address: z.string().nullable(),
  tax_identification: z.string(),
  latitude: z.number(),
  longitude: z.number(),
  is_active: z.boolean(),
  verification_status: allVerificationStatusEnum,
  last_decision_audit_id: z.uuid().nullable(),
  created_at: z.coerce.date(),
  updated_at: z.coerce.date(),
  verified_at: z.coerce.date().nullable(),
});

export const updateMerchantSchema = z.object({
  name: z
    .string()
    .trim()
    .min(3, "Name must contain at least 3 characters.")
    .optional(),
  address: z.string().trim().nullable().optional(),
  latitude: z
    .number()
    .refine((val) => Math.abs(val) <= 90, "Invalid latitude")
    .optional(),
  longitude: z
    .number()
    .refine((val) => Math.abs(val) <= 180, "Invalid longitude")
    .optional(),
  is_active: z.boolean().optional(),
});

export const merchantParamsSchema = z.object({
  id: z.uuid("Invalid merchant ID format. It must be a valid UUID."),
});

export const searchMerchantQuerySchema = z.object({
  query: z.string().default(""),
  page: z.coerce.number().int().min(1).default(1),
  is_active: z.preprocess((val) => {
    if (val === "true") return true;
    if (val === "false") return false;
    return undefined;
  }, z.boolean().optional()),
  verification_status: allVerificationStatusEnum.optional(),
});

export const nearbyMerchantsQuerySchema = z.object({
  latitude: z.coerce
    .number()
    .refine((val) => Math.abs(val) <= 90, "Invalid latitude"),
  longitude: z.coerce
    .number()
    .refine((val) => Math.abs(val) <= 180, "Invalid longitude"),
});
