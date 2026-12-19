import { buildApp } from "~/app/build-app";
import { prisma } from "~/infra/database/prisma";
import { env } from "~/infra/env";

async function start() {
  const app = buildApp();

  const shutdown = async (signal: NodeJS.Signals) => {
    app.log.info({ signal }, "Shutting down gracefully...");
    try {
      await app.close();
      await prisma.$disconnect();
      process.exit(0);
    } catch (err) {
      app.log.error({ err }, "Error during graceful shutdown");
      process.exit(1);
    }
  };

  process.once("SIGINT", () => void shutdown("SIGINT"));
  process.once("SIGTERM", () => void shutdown("SIGTERM"));

  try {
    await app.listen({
      host: "0.0.0.0",
      port: env.PORT,
    });
    app.log.info(`HTTP server running on port ${env.PORT}`);
  } catch (err) {
    app.log.error({ err }, "Failed to start HTTP server");
    await prisma.$disconnect();
    process.exit(1);
  }
}

void start();
