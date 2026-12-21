import { Prisma } from '@prisma/client';
import { prisma } from './prisma';

interface AuditEntry {
  actorId?: string | null;
  action: string;
  entityType: string;
  entityId: string;
  beforeJson?: unknown;
  afterJson?: unknown;
  requestId?: string;
  ipAddress?: string;
}

export async function recordAuditLog(
  entry: AuditEntry,
  tx?: Prisma.TransactionClient,
): Promise<void> {
  const client = tx ?? prisma;
  await client.auditLog.create({
    data: {
      actorId: entry.actorId ?? null,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      beforeJson: entry.beforeJson ? (entry.beforeJson as Prisma.InputJsonValue) : undefined,
      afterJson: entry.afterJson ? (entry.afterJson as Prisma.InputJsonValue) : undefined,
      requestId: entry.requestId,
      ipAddress: entry.ipAddress,
    },
  });
}
