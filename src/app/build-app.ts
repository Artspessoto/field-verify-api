import fastifyCors from "@fastify/cors";
import fastifyHelmet from "@fastify/helmet";
import fastifyRateLimit from "@fastify/rate-limit";
import fastify, { FastifyInstance } from "fastify";
import {
  serializerCompiler,
  validatorCompiler,
} from "fastify-type-provider-zod";
import { env } from "~/infra/env";
import { authPlugin } from "~/infra/http/auth-plugin";
import { errorHandler } from "~/infra/http/error-handler";
import { healthRoutes } from "~/infra/http/health.routes";
import { createVerifyJWT } from "~/infra/http/middlewares/verify-jwt";
import { swaggerPlugin } from "~/infra/http/swagger-plugin";
import { auditsRoutes } from "~/modules/audits/http/audits.routes";
import { merchantsRoutes } from "~/modules/merchants/http/merchants.routes";
import { usersRoutes } from "~/modules/users/http/users.routes";
import { AppContainer, createProductionContainer } from "./container";

export interface BuildAppOptions {
  container?: AppContainer;
  logger?: boolean;
  rateLimitMax?: number;
}

export function buildApp(options: BuildAppOptions = {}): FastifyInstance {
  const container = options.container ?? createProductionContainer();
  const enableLogger = options.logger ?? env.NODE_ENV !== "test";

  const app = fastify({
    logger: enableLogger
      ? {
          transport:
            env.NODE_ENV === "dev" ? { target: "pino-pretty" } : undefined,
        }
      : false,
  });

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  app.register(fastifyHelmet);

  app.register(fastifyCors, {
    origin: env.APP_WEB_URL,
    credentials: true,
  });

  app.register(fastifyRateLimit, {
    max: options.rateLimitMax ?? 100,
    timeWindow: "1 minute",
  });

  app.register(authPlugin);
  app.register(swaggerPlugin);

  const verifyJWT = createVerifyJWT(container.findAuthUser);

  app.register(healthRoutes, {
    checkDatabase: container.checkDatabase,
  });
  app.register(usersRoutes, { usersModule: container.users, verifyJWT });
  app.register(merchantsRoutes, {
    merchantsModule: container.merchants,
    verifyJWT,
  });
  app.register(auditsRoutes, { auditsModule: container.audits, verifyJWT });

  app.setErrorHandler(errorHandler);

  return app;
}
