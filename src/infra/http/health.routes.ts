import { FastifyInstance } from "fastify";
import { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";

export interface HealthRoutesOptions {
  checkDatabase: () => Promise<boolean>;
}

const healthResponseSchema = z.object({
  status: z.enum(["ok", "degraded"]),
  database: z.enum(["up", "down"]),
  timestamp: z.iso.datetime(),
});

export async function healthRoutes(
  app: FastifyInstance,
  options: HealthRoutesOptions,
) {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();

  typedApp.get(
    "/health",
    {
      schema: {
        tags: ["System"],
        summary: "Health and database readiness probe",
        response: {
          200: healthResponseSchema,
          503: healthResponseSchema,
        },
      },
    },
    async (_request, reply) => {
      const dbUp = await options.checkDatabase();
      const statusCode = dbUp ? 200 : 503;

      return reply.status(statusCode).send({
        status: dbUp ? "ok" : "degraded",
        database: dbUp ? "up" : "down",
        timestamp: new Date().toISOString(),
      });
    },
  );
}
