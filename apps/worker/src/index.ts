import { PrismaClient } from '@prisma/client';
import { Job, Worker } from 'bullmq';
import dotenv from 'dotenv';
import IORedis from 'ioredis';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });
dotenv.config();

const prisma = new PrismaClient();
const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';

async function startWorker() {
  const connection = new IORedis(redisUrl, {
    maxRetriesPerRequest: null,
    lazyConnect: true,
    connectTimeout: 2000,
  });

  try {
    await connection.connect();
    await connection.ping();
  } catch (err) {
    console.warn('[InsureCore Worker] Redis unavailable, exiting cleanly:', err instanceof Error ? err.message : err);
    await prisma.$disconnect();
    process.exit(0);
  }

  const worker = new Worker(
    'document-processing',
    async (job: Job) => {
      const { documentId, jobRecordId } = job.data as {
        documentId: string;
        storageKey: string;
        jobRecordId?: string;
      };

      if (jobRecordId) {
        await prisma.backgroundJob.update({
          where: { id: jobRecordId },
          data: { status: 'PROCESSING', attempts: job.attemptsMade + 1 },
        });
      }

      // Simulate deterministic malware/completeness scan in sandbox
      await prisma.document.update({
        where: { id: documentId },
        data: { status: 'VERIFIED' },
      });

      if (jobRecordId) {
        await prisma.backgroundJob.update({
          where: { id: jobRecordId },
          data: { status: 'COMPLETED', resultJson: { verified: true, scannedAt: new Date().toISOString() } },
        });
      }

      return { documentId, verified: true };
    },
    { connection },
  );

  worker.on('failed', async (job: Job | undefined, err: Error) => {
    if (job?.data?.jobRecordId) {
      await prisma.backgroundJob.update({
        where: { id: job.data.jobRecordId },
        data: { status: 'FAILED', errorMsg: err.message },
      });
    }
  });

  console.log('[InsureCore Worker] Document processing worker started');

  const shutdown = async () => {
    await worker.close();
    await connection.quit();
    await prisma.$disconnect();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startWorker();
