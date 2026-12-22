import { createServer } from "node:http";
import { env } from "./config/env.js";
import { logger } from "./infrastructure/logger.js";
import { prisma } from "./infrastructure/prisma.js";
import { connectRedis, redis } from "./infrastructure/redis.js";
import { createApp } from "./presentation/http/app.js";
import { attachSockets } from "./presentation/sockets/index.js";

async function bootstrap() {
  await connectRedis();
  await prisma.$connect();

  const app = createApp();
  const httpServer = createServer(app);
  attachSockets(httpServer);

  httpServer.listen(env.PORT, () => {
    logger.info({ port: env.PORT }, "jam_backend_started");
  });

  const shutdown = async () => {
    logger.info("shutting_down");
    httpServer.close();
    await prisma.$disconnect();
    redis.disconnect();
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

bootstrap().catch((error) => {
  logger.error({ err: error }, "bootstrap_failed");
  process.exit(1);
});
