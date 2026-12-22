import { FastifyInstance } from "fastify";
import { ZodTypeProvider } from "fastify-type-provider-zod";
import { VerifyJWTHook } from "~/infra/http/middlewares/verify-jwt";
import { verifyUserRole } from "~/infra/http/middlewares/verify-user-role";
import { MerchantsModule } from "../merchants.container";
import {
  merchantDetailsDoc,
  nearbyMerchantsDoc,
  registerMerchantDoc,
  searchMerchantsDoc,
  updateMerchantDoc,
} from "../schemas/merchant.docs";

export interface MerchantsRoutesOptions {
  merchantsModule: MerchantsModule;
  verifyJWT: VerifyJWTHook;
}

export async function merchantsRoutes(
  app: FastifyInstance,
  { merchantsModule, verifyJWT }: MerchantsRoutesOptions,
) {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();
  const adminOnly = { onRequest: [verifyUserRole("ADMIN")] };

  typedApp.addHook("onRequest", verifyJWT);

  typedApp.post(
    "/merchants",
    { ...adminOnly, schema: registerMerchantDoc },
    async (req, reply) => {
      const { merchant } = await merchantsModule.registerMerchant.execute(
        req.body,
      );
      return reply.status(201).send({ merchant });
    },
  );

  typedApp.get(
    "/merchants",
    { ...adminOnly, schema: searchMerchantsDoc },
    async (req, reply) => {
      const { merchants, totalCount } =
        await merchantsModule.getAllMerchants.execute({
          query: req.query.query,
          page: req.query.page,
          isActive: req.query.is_active,
          verificationStatus: req.query.verification_status,
        });

      return reply.status(200).send({ merchants, totalCount });
    },
  );

  typedApp.patch(
    "/merchants/:id",
    { ...adminOnly, schema: updateMerchantDoc },
    async (req, reply) => {
      const { merchant } = await merchantsModule.updateMerchantInfo.execute({
        id: req.params.id,
        name: req.body.name,
        address: req.body.address,
        latitude: req.body.latitude,
        longitude: req.body.longitude,
        isActive: req.body.is_active,
      });

      return reply.status(200).send({ merchant });
    },
  );

  typedApp.get(
    "/merchants/nearby",
    { schema: nearbyMerchantsDoc },
    async (req, reply) => {
      const { merchants } = await merchantsModule.fetchNearbyMerchants.execute({
        userLatitude: req.query.latitude,
        userLongitude: req.query.longitude,
      });

      return reply.status(200).send({ merchants });
    },
  );

  typedApp.get(
    "/merchants/:id",
    { schema: merchantDetailsDoc },
    async (req, reply) => {
      const { merchant } = await merchantsModule.getMerchantDetails.execute({
        merchantId: req.params.id,
      });

      return reply.status(200).send({ merchant });
    },
  );
}
