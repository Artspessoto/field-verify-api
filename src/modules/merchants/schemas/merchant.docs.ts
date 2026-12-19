import { z } from "zod";
import {
  merchantParamsSchema,
  merchantResponseSchema,
  merchantSchema,
  nearbyMerchantsQuerySchema,
  searchMerchantQuerySchema,
  updateMerchantSchema,
} from "./merchant.schema";

const security = [{ bearerAuth: [] }];

export const registerMerchantDoc = {
  tags: ["Merchants"],
  summary: "Register a new merchant (Admin only)",
  security,
  body: merchantSchema,
  response: {
    201: z.object({ merchant: merchantResponseSchema }),
  },
};

export const updateMerchantDoc = {
  tags: ["Merchants"],
  summary: "Update merchant details (Admin only)",
  security,
  params: merchantParamsSchema,
  body: updateMerchantSchema,
  response: {
    200: z.object({ merchant: merchantResponseSchema }),
  },
};

export const searchMerchantsDoc = {
  tags: ["Merchants"],
  summary: "List and filter merchants by name, address, or CNPJ (Admin only)",
  security,
  querystring: searchMerchantQuerySchema,
  response: {
    200: z.object({
      merchants: z.array(merchantResponseSchema),
      totalCount: z.number(),
    }),
  },
};

export const nearbyMerchantsDoc = {
  tags: ["Merchants"],
  summary: "Fetch active nearby merchants within 10km ordered by distance",
  security,
  querystring: nearbyMerchantsQuerySchema,
  response: {
    200: z.object({
      merchants: z.array(merchantResponseSchema),
    }),
  },
};

export const merchantDetailsDoc = {
  tags: ["Merchants"],
  summary: "Get merchant details by ID",
  security,
  params: merchantParamsSchema,
  response: {
    200: z.object({ merchant: merchantResponseSchema }),
  },
};
