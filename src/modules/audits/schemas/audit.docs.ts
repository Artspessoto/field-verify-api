import { z } from "zod";
import {
  agentAuditsHistoryQuerySchema,
  auditDetailsResponseSchema,
  auditParamsSchema,
  auditResponseSchema,
  checkInParamsSchema,
  createCheckInBodySchema,
  evaluateAuditBodySchema,
  overrideAuditBodySchema,
  searchAuditsQuerySchema,
  submitAuditBodySchema,
  uploadPhotosBodySchema,
} from "./audit.schema";

const security = [{ bearerAuth: [] }];

export const checkInDoc = {
  tags: ["Audits"],
  summary:
    "Check-in at a merchant within 100m to start a new audit (Agent only)",
  security,
  params: checkInParamsSchema,
  body: createCheckInBodySchema,
  response: {
    201: z.object({ audit: auditResponseSchema }),
  },
};

export const uploadPhotosDoc = {
  tags: ["Audits"],
  summary:
    "Generate private S3 pre-signed PUT URLs for photographic evidences (Agent only)",
  security,
  params: auditParamsSchema,
  body: uploadPhotosBodySchema,
  response: {
    200: z.object({
      uploads: z.array(
        z.object({
          objectKey: z.string(),
          uploadUrl: z.url(),
        }),
      ),
    }),
  },
};

export const submitAuditDoc = {
  tags: ["Audits"],
  summary:
    "Submit completed audit after >= 20 min stay, GPS check-out, and >= 3 verified photos (Agent only)",
  security,
  params: auditParamsSchema,
  body: submitAuditBodySchema,
  response: {
    200: z.object({ audit: auditResponseSchema }),
  },
};

export const agentHistoryDoc = {
  tags: ["Audits"],
  summary: "Get authenticated agent's audit history (Agent only)",
  security,
  querystring: agentAuditsHistoryQuerySchema,
  response: {
    200: z.object({
      audits: z.array(auditResponseSchema),
      totalCount: z.number(),
    }),
  },
};

export const auditDetailsDoc = {
  tags: ["Audits"],
  summary:
    "Get audit details with temporary pre-signed photo read URLs and decision history",
  security,
  params: auditParamsSchema,
  response: {
    200: z.object({ audit: auditDetailsResponseSchema }),
  },
};

export const searchAuditsDoc = {
  tags: ["Audits"],
  summary: "Search and prioritize audits by status and risk score (Admin only)",
  security,
  querystring: searchAuditsQuerySchema,
  response: {
    200: z.object({
      audits: z.array(auditResponseSchema),
      totalCount: z.number(),
    }),
  },
};

export const evaluateAuditDoc = {
  tags: ["Audits"],
  summary:
    "Evaluate a submitted audit and record immutable decision log (Admin only)",
  security,
  params: auditParamsSchema,
  body: evaluateAuditBodySchema,
  response: {
    200: z.object({ audit: auditResponseSchema }),
  },
};

export const overrideAuditDoc = {
  tags: ["Audits"],
  summary:
    "Override an evaluated audit decision with justification and immutable log (Admin only)",
  security,
  params: auditParamsSchema,
  body: overrideAuditBodySchema,
  response: {
    200: z.object({ audit: auditResponseSchema }),
  },
};
