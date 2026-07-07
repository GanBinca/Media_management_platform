import type { Request } from 'express';
import { prisma } from './prisma.js';

export async function writeOperationLog(
  request: Request,
  action: string,
  resourceType: string,
  resourceId: string,
  metadata: Record<string, unknown> = {}
): Promise<void> {
  if (!request.userId) {
    return;
  }

  await prisma.operationLog.create({
    data: {
      userId: request.userId,
      action,
      resourceType,
      resourceId,
      ip: request.ip,
      userAgent: request.header('user-agent') ?? '',
      metadata: JSON.stringify(metadata)
    }
  });
}
