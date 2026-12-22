import { FastifyInstance } from "fastify";
import { ZodTypeProvider } from "fastify-type-provider-zod";
import { VerifyJWTHook } from "~/infra/http/middlewares/verify-jwt";
import { verifyUserRole } from "~/infra/http/middlewares/verify-user-role";
import { AuditsModule } from "../audits.container";
import {
  agentHistoryDoc,
  auditDetailsDoc,
  checkInDoc,
  evaluateAuditDoc,
  overrideAuditDoc,
  searchAuditsDoc,
  submitAuditDoc,
  uploadPhotosDoc,
} from "../schemas/audit.docs";

export interface AuditsRoutesOptions {
  auditsModule: AuditsModule;
  verifyJWT: VerifyJWTHook;
}

export async function auditsRoutes(
  app: FastifyInstance,
  { auditsModule, verifyJWT }: AuditsRoutesOptions,
) {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();
  const agentOnly = { onRequest: [verifyUserRole("AGENT")] };
  const adminOnly = { onRequest: [verifyUserRole("ADMIN")] };

  typedApp.addHook("onRequest", verifyJWT);

  //field operations, strictly to AGENT role
  typedApp.post(
    "/audits/check-in/:merchant_id",
    { ...agentOnly, schema: checkInDoc },
    async (req, reply) => {
      const { audit } = await auditsModule.checkIn.execute({
        merchantId: req.params.merchant_id,
        userId: req.user.sub,
        userLatitude: req.body.latitude,
        userLongitude: req.body.longitude,
      });

      return reply.status(201).send({ audit });
    },
  );

  typedApp.post(
    "/audits/:audit_id/upload-url",
    { ...agentOnly, schema: uploadPhotosDoc },
    async (req, reply) => {
      const { uploads } = await auditsModule.generateUploadUrls.execute({
        userId: req.user.sub,
        auditId: req.params.audit_id,
        files: req.body.files,
      });

      return reply.status(200).send({ uploads });
    },
  );

  typedApp.patch(
    "/audits/:audit_id/submit",
    { ...agentOnly, schema: submitAuditDoc },
    async (req, reply) => {
      const { audit } = await auditsModule.submitAudit.execute({
        auditId: req.params.audit_id,
        userId: req.user.sub,
        photos: req.body.photos,
        notes: req.body.notes,
        userLatitude: req.body.latitude,
        userLongitude: req.body.longitude,
      });

      return reply.status(200).send({ audit });
    },
  );

  typedApp.get(
    "/audits/history",
    { ...agentOnly, schema: agentHistoryDoc },
    async (req, reply) => {
      const { audits, totalCount } =
        await auditsModule.fetchAgentHistory.execute({
          userId: req.user.sub,
          page: req.query.page,
        });

      return reply.status(200).send({ audits, totalCount });
    },
  );

  //shared read access (AGENT: own audit only; ADMIN: any audit)
  typedApp.get(
    "/audits/:audit_id",
    { schema: auditDetailsDoc },
    async (req, reply) => {
      const { audit } = await auditsModule.getAuditDetails.execute({
        auditId: req.params.audit_id,
        userId: req.user.sub,
        userRole: req.user.role,
      });

      return reply.status(200).send({ audit });
    },
  );

  //supervisor review operations (to ADMIN role)
  typedApp.get(
    "/audits",
    { ...adminOnly, schema: searchAuditsDoc },
    async (req, reply) => {
      const { audits, totalCount } = await auditsModule.searchAudits.execute({
        page: req.query.page,
        status: req.query.status,
        minRiskScore: req.query.min_risk_score,
      });

      return reply.status(200).send({ audits, totalCount });
    },
  );

  typedApp.patch(
    "/audits/:audit_id/evaluate",
    { ...adminOnly, schema: evaluateAuditDoc },
    async (req, reply) => {
      const { audit } = await auditsModule.evaluateAudit.execute({
        auditId: req.params.audit_id,
        supervisorId: req.user.sub,
        status: req.body.status,
        supervisorReview: req.body.supervisor_review,
      });

      return reply.status(200).send({ audit });
    },
  );

  typedApp.patch(
    "/audits/:audit_id/override",
    { ...adminOnly, schema: overrideAuditDoc },
    async (req, reply) => {
      const { audit } = await auditsModule.overrideAuditDecision.execute({
        auditId: req.params.audit_id,
        supervisorId: req.user.sub,
        newStatus: req.body.new_status,
        justification: req.body.justification,
      });

      return reply.status(200).send({ audit });
    },
  );
}
