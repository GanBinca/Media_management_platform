import type { Prisma } from '@prisma/client';
import { Router } from 'express';
import { asyncHandler, HttpError, notFound } from '../../shared/errors.js';
import { sendModuleStatus } from '../../shared/http.js';
import { readPagination } from '../../shared/pagination.js';
import { prisma } from '../../shared/prisma.js';
import { getRequestUserId, requireUserId } from '../../shared/request-context.js';
import { ensureAllowed, parseJsonValue, readBody, readOptionalString, readRequiredString } from '../../shared/validation.js';
import { MockPlatformAdapter, type MockSyncTarget } from './mock-platform-adapter.js';

const SYNC_DIMENSIONS = ['platform', 'account', 'content'] as const;
const adapter = new MockPlatformAdapter();

export function createSyncRouter(): Router {
  const router = Router();

  router.get('/status', (_request, response) => {
    sendModuleStatus(response, 'sync');
  });

  router.use(requireUserId);

  router.get(
    '/jobs',
    asyncHandler(async (request, response) => {
      const userId = getRequestUserId(request);
      const { skip, take } = readPagination(request);
      const status = readQueryString(request.query.status);
      const type = readQueryString(request.query.type);
      const conditions: Prisma.SyncJobWhereInput[] = [{ userId }];

      if (status) conditions.push({ status });
      if (type) conditions.push({ type });

      const where: Prisma.SyncJobWhereInput = { AND: conditions };
      const [items, total] = await Promise.all([
        prisma.syncJob.findMany({
          where,
          skip,
          take,
          orderBy: { createdAt: 'desc' },
          include: syncJobInclude
        }),
        prisma.syncJob.count({ where })
      ]);

      response.json({
        ok: true,
        data: {
          items: items.map(serializeSyncJob),
          total
        }
      });
    })
  );

  router.post(
    '/jobs',
    asyncHandler(async (request, response) => {
      const userId = getRequestUserId(request);
      const body = readBody(request.body);
      const dimension = ensureAllowed(readRequiredString(body, 'dimension', 30), 'dimension', SYNC_DIMENSIONS);
      const platformId = readOptionalString(body, 'platformId');
      const accountId = readOptionalString(body, 'accountId');
      const contentId = readOptionalString(body, 'contentId');
      const resolvedPlatformId = await resolveSyncJobPlatformId(userId, { dimension, platformId, accountId, contentId });
      const job = await prisma.syncJob.create({
        data: {
          userId,
          platformId: resolvedPlatformId,
          accountId: accountId ?? null,
          type: dimension,
          status: 'pending',
          failureReason: JSON.stringify({ platformId, accountId, contentId })
        },
        include: syncJobInclude
      });
      const executedJob = await executeSyncJob(userId, job.id, { dimension, platformId, accountId, contentId }, request.ip ?? '', request.header('user-agent') ?? '');

      response.status(201).json({
        ok: true,
        data: serializeSyncJob(executedJob)
      });
    })
  );

  router.get(
    '/jobs/:jobId',
    asyncHandler(async (request, response) => {
      const job = await findOwnedSyncJob(getRequestUserId(request), request.params.jobId);

      response.json({
        ok: true,
        data: serializeSyncJob(job)
      });
    })
  );

  router.post(
    '/jobs/:jobId/retry',
    asyncHandler(async (request, response) => {
      const userId = getRequestUserId(request);
      const job = await findOwnedSyncJob(userId, request.params.jobId);
      const metadata = parseJsonValue(job.failureReason, {});
      const input = isSyncMetadata(metadata)
        ? {
            dimension: ensureAllowed(job.type, 'type', SYNC_DIMENSIONS),
            platformId: metadata.platformId,
            accountId: metadata.accountId,
            contentId: metadata.contentId
          }
        : {
            dimension: ensureAllowed(job.type, 'type', SYNC_DIMENSIONS),
            platformId: job.platformId,
            accountId: job.accountId ?? undefined,
            contentId: undefined
          };
      const executedJob = await executeSyncJob(userId, job.id, input, request.ip ?? '', request.header('user-agent') ?? '', true);

      response.json({
        ok: true,
        data: serializeSyncJob(executedJob)
      });
    })
  );

  return router;
}

const syncJobInclude = {
  account: true,
  platform: true
} satisfies Prisma.SyncJobInclude;

type SyncJobRecord = Prisma.SyncJobGetPayload<{ include: typeof syncJobInclude }>;

interface SyncInput {
  readonly dimension: string;
  readonly platformId?: string;
  readonly accountId?: string;
  readonly contentId?: string;
}

async function resolveSyncJobPlatformId(userId: string, input: SyncInput): Promise<string> {
  if (input.dimension === 'platform') {
    const platformId = requireSyncField(input.platformId, 'platformId');
    const platform = await prisma.platform.findUnique({ where: { id: platformId }, select: { id: true } });
    if (!platform) throw notFound('Platform');
    return platformId;
  }

  if (input.dimension === 'account') {
    const accountId = requireSyncField(input.accountId, 'accountId');
    const account = await prisma.account.findFirst({ where: { id: accountId, userId }, select: { platformId: true } });
    if (!account) throw notFound('Account');
    return account.platformId;
  }

  const contentId = requireSyncField(input.contentId, 'contentId');
  const content = await prisma.content.findFirst({
    where: { id: contentId, userId },
    include: { accounts: { include: { account: { select: { platformId: true } } } } }
  });

  if (!content) throw notFound('Content');
  const platformId = content.accounts[0]?.account.platformId;
  if (!platformId) throw new HttpError(400, 'Content sync requires at least one linked account');
  return platformId;
}

async function executeSyncJob(
  userId: string,
  jobId: string,
  input: SyncInput,
  ip: string,
  userAgent: string,
  isRetry = false
): Promise<SyncJobRecord> {
  await prisma.syncJob.update({
    where: { id: jobId },
    data: {
      status: 'running',
      startedAt: new Date(),
      finishedAt: null,
      failureReason: JSON.stringify(input),
      retryCount: isRetry ? { increment: 1 } : undefined
    }
  });

  try {
    const targets = await resolveTargets(userId, input);
    const results = await adapter.syncMetrics(targets);

    await prisma.$transaction(async (transaction) => {
      for (const result of results) {
        await transaction.metric.create({
          data: {
            userId,
            platformId: result.platformId,
            accountId: result.accountId,
            contentId: result.contentId,
            views: result.views,
            likes: result.likes,
            comments: result.comments,
            favorites: result.favorites,
            shares: result.shares,
            followersGained: result.followersGained,
            conversions: result.conversions,
            recordedAt: result.recordedAt
          }
        });
        await transaction.account.update({
          where: { id: result.accountId },
          data: { followers: result.followers }
        });
      }

      await transaction.operationLog.create({
        data: {
          userId,
          action: 'sync.job.execute',
          resourceType: 'SyncJob',
          resourceId: jobId,
          ip,
          userAgent,
          metadata: JSON.stringify({ mock: true, dimension: input.dimension, syncedMetricCount: results.length })
        }
      });
    });

    return prisma.syncJob.update({
      where: { id: jobId },
      data: {
        status: 'success',
        finishedAt: new Date(),
        failureReason: ''
      },
      include: syncJobInclude
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown sync error';
    const failedJob = await prisma.syncJob.update({
      where: { id: jobId },
      data: {
        status: 'failed',
        finishedAt: new Date(),
        failureReason: message
      },
      include: syncJobInclude
    });

    return failedJob;
  }
}

async function resolveTargets(userId: string, input: SyncInput): Promise<MockSyncTarget[]> {
  if (input.dimension === 'platform') {
    const platformId = requireSyncField(input.platformId, 'platformId');
    const platform = await prisma.platform.findUnique({ where: { id: platformId } });
    if (!platform) throw notFound('Platform');

    const accounts = await prisma.account.findMany({ where: { userId, platformId, status: { not: 'archived' } } });
    if (!accounts.length) throw new HttpError(400, 'No active accounts found for platform sync');

    const contents = await prisma.content.findMany({
      where: { userId, accounts: { some: { accountId: { in: accounts.map((account) => account.id) } } } },
      include: { accounts: true }
    });

    const targets: MockSyncTarget[] = [];
    accounts.forEach((account) => {
      const accountContents = contents.filter((content) => content.accounts.some((item) => item.accountId === account.id));
      if (accountContents.length) {
        accountContents.forEach((content) => targets.push({ platform, account, content }));
      } else {
        targets.push({ platform, account, content: null });
      }
    });
    return targets;
  }

  if (input.dimension === 'account') {
    const accountId = requireSyncField(input.accountId, 'accountId');
    const account = await prisma.account.findFirst({ where: { id: accountId, userId }, include: { platform: true } });
    if (!account) throw notFound('Account');

    const contents = await prisma.content.findMany({ where: { userId, accounts: { some: { accountId } } } });
    return contents.length
      ? contents.map((content): MockSyncTarget => ({ platform: account.platform, account, content }))
      : [{ platform: account.platform, account, content: null }];
  }

  const contentId = requireSyncField(input.contentId, 'contentId');
  const content = await prisma.content.findFirst({
    where: { id: contentId, userId },
    include: { accounts: { include: { account: { include: { platform: true } } } } }
  });
  if (!content) throw notFound('Content');
  if (!content.accounts.length) throw new HttpError(400, 'Content sync requires at least one linked account');

  return content.accounts.map((item) => ({ platform: item.account.platform, account: item.account, content }));
}

async function findOwnedSyncJob(userId: string, jobId: string): Promise<SyncJobRecord> {
  const job = await prisma.syncJob.findFirst({ where: { id: jobId, userId }, include: syncJobInclude });
  if (!job) throw notFound('SyncJob');
  return job;
}

function serializeSyncJob(job: SyncJobRecord) {
  const metadata = isJsonMetadata(job.failureReason) ? parseJsonValue(job.failureReason, {}) : {};
  return {
    id: job.id,
    userId: job.userId,
    platformId: job.platformId,
    platform: job.platform,
    accountId: job.accountId,
    account: job.account,
    type: job.type,
    status: job.status,
    startedAt: job.startedAt,
    finishedAt: job.finishedAt,
    failureReason: isJsonMetadata(job.failureReason) ? '' : job.failureReason,
    metadata,
    retryCount: job.retryCount,
    createdAt: job.createdAt,
    updatedAt: job.updatedAt
  };
}

function requireSyncField(value: string | undefined, field: string): string {
  if (!value) throw new HttpError(400, `${field} is required for sync job`);
  return value;
}

function isSyncMetadata(value: unknown): value is { platformId?: string; accountId?: string; contentId?: string } {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isJsonMetadata(value: string): boolean {
  return value.trim().startsWith('{');
}

function readQueryString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}
