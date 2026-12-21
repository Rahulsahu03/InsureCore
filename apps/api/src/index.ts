import { app } from './app';
import { env } from './config/env';
import { logger } from './lib/logger';
import { prisma } from './lib/prisma';
import { closeQueue, initQueue } from './lib/redis';

async function start() {
  await initQueue();

  const server = app.listen(env.port, () => {
    logger.info(`InsureCore API listening on port ${env.port}`, { env: env.nodeEnv });
  });

  const shutdown = async (signal: string) => {
    logger.info(`Received ${signal}, shutting down gracefully...`);
    server.close(async () => {
      await closeQueue();
      await prisma.$disconnect();
      logger.info('InsureCore API shutdown complete');
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

start().catch((err) => {
  logger.error('Failed to start InsureCore API', {
    error: err instanceof Error ? err.message : 'unknown',
  });
  process.exit(1);
});
