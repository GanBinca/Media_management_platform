import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Account, AccountAuthorization, Content, Platform, Prisma } from '@prisma/client';
import { Router } from 'express';
import type { Request } from 'express';
import type { BackendEnv } from '../../config/env.js';
import { asyncHandler, HttpError, notFound } from '../../shared/errors.js';
import { sendModuleStatus } from '../../shared/http.js';
import { writeOperationLog } from '../../shared/operation-log.js';
import { readPagination } from '../../shared/pagination.js';
import { prisma } from '../../shared/prisma.js';
import { getRequestUserId, requireUserId } from '../../shared/request-context.js';
import {
  ensureAllowed,
  isRecord,
  parseJsonValue,
  readBody,
  readOptionalDate,
  readOptionalRecord,
  readOptionalString,
  readOptionalStringArray,
  readRequiredString,
  stringifyJson
} from '../../shared/validation.js';
import { createDouyinPlatformAdapter } from '../douyin/douyin-platform-adapter.js';
import { readEncryptedTokens, storeEncryptedTokens } from '../oauth/token-vault.service.js';
import { MockPublishAdapter, type PublishAttemptResult, type PublishTarget } from './mock-publish-adapter.js';

const PUBLISH_MODES = ['immediate', 'scheduled'] as const;
const PUBLISH_JOB_STATUSES = ['draft', 'pending', 'scheduled', 'publishing', 'success', 'failed', 'cancelled'] as const;

const adapter = new MockPublishAdapter();

type PublishMode = (typeof PUBLISH_MODES)[number];
type PublishJobStatus = (typeof PUBLISH_JOB_STATUSES)[number];

type AccountRecord = Account & {
  platform: Platform;
  authorizations: AccountAuthorization[];
};

type PublishJobRecord = Prisma.PublishJobGetPayload<{ include: typeof publishJobInclude }>;

interface PublishPayloadSnapshot {
  readonly note: string;
  readonly contentTitle: string;
  readonly platforms: string[];
  readonly mockArchitecture: boolean;
  readonly platformPayload: PlatformPublishPayload;
}

interface PlatformPublishPayload {
  readonly douyin?: {
    readonly videoId: string;
  };
}

interface PublishResultWriteData {
  readonly accountId: string;
  readonly platformId: string;
  readonly status: 'success' | 'failed' | 'skipped';
  readonly platformPostId: string;
  readonly publishUrl: string;
  readonly errorCode: string;
  readonly errorMessage: string;
  readonly assistedOnly: boolean;
  readonly publishedAt: Date | null;
}

export function createPublishRouter(env: BackendEnv): Router {
  const router = Router();

  router.get('/status', (_request, response) => {
    sendModuleStatus(response, 'publish');
  });

  router.use(requireUserId);

  router.get(
    '/jobs',
    asyncHandler(async (request, response) => {
      const userId = getRequestUserId(request);
      const { skip, take } = readPagination(request);
      const contentId = readQueryString(request.query.contentId);
      const status = readQueryString(request.query.status);
      const mode = readQueryString(request.query.mode);
      const conditions: Prisma.PublishJobWhereInput[] = [{ userId }];

      if (contentId) conditions.push({ contentId });
      if (status) conditions.push({ status });
      if (mode) conditions.push({ mode });

      const where: Prisma.PublishJobWhereInput = { AND: conditions };
      const [items, total] = await Promise.all([
        prisma.publishJob.findMany({
          where,
          skip,
          take,
          orderBy: { createdAt: 'desc' },
          include: publishJobInclude
        }),
        prisma.publishJob.count({ where })
      ]);

      response.json({
        ok: true,
        data: {
          items: items.map(serializePublishJob),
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
      const input = await readCreatePublishJobInput(userId, body);

      const created = await prisma.$transaction(async (transaction) => {
        await syncContentAccounts(transaction, input.content.id, input.accountIds);
        await updateContentForPublishPlan(transaction, input.content.id, input.mode, input.scheduledAt);

        return transaction.publishJob.create({
          data: {
            userId,
            contentId: input.content.id,
            mode: input.mode,
            scheduledAt: input.scheduledAt,
            status: input.mode === 'scheduled' ? 'scheduled' : 'publishing',
            accountIds: stringifyJson(input.accountIds, []),
            platformIds: stringifyJson(input.platformIds, []),
            payloadSnapshot: stringifyJson(
              {
                note: input.note,
                contentTitle: input.content.title,
                platforms: input.platformNames,
                mockArchitecture: false,
                platformPayload: input.platformPayload
              } satisfies PublishPayloadSnapshot,
              {}
            )
          },
          include: publishJobInclude
        });
      });

      await writeOperationLog(request, 'publish.job.create', 'PublishJob', created.id, {
        mode: input.mode,
        accountCount: input.accountIds.length,
        mockArchitecture: false
      });

      const job = input.mode === 'immediate'
        ? await executePublishJobById(env, userId, created.id, request, 'publish.job.execute')
        : await findOwnedPublishJob(userId, created.id);

      response.status(201).json({
        ok: true,
        data: serializePublishJob(job)
      });
    })
  );

  router.get(
    '/jobs/:jobId',
    asyncHandler(async (request, response) => {
      const job = await findOwnedPublishJob(getRequestUserId(request), request.params.jobId);

      response.json({
        ok: true,
        data: serializePublishJob(job)
      });
    })
  );

  router.post(
    '/jobs/:jobId/execute',
    asyncHandler(async (request, response) => {
      const job = await executePublishJobById(env, getRequestUserId(request), request.params.jobId, request, 'publish.job.execute');

      response.json({
        ok: true,
        data: serializePublishJob(job)
      });
    })
  );

  router.post(
    '/jobs/:jobId/cancel',
    asyncHandler(async (request, response) => {
      const userId = getRequestUserId(request);
      const job = await findOwnedPublishJob(userId, request.params.jobId);

      if (!['draft', 'pending', 'scheduled'].includes(job.status)) {
        throw new HttpError(400, 'Only draft, pending or scheduled publish jobs can be cancelled');
      }

      const cancelled = await prisma.publishJob.update({
        where: { id: job.id },
        data: {
          status: 'cancelled',
          lastError: ''
        },
        include: publishJobInclude
      });

      await writeOperationLog(request, 'publish.job.cancel', 'PublishJob', job.id, {
        previousStatus: job.status
      });

      response.json({
        ok: true,
        data: serializePublishJob(cancelled)
      });
    })
  );

  router.post(
    '/jobs/:jobId/retry',
    asyncHandler(async (request, response) => {
      const job = await retryFailedPublishResults(env, getRequestUserId(request), request.params.jobId, request);

      response.json({
        ok: true,
        data: serializePublishJob(job)
      });
    })
  );

  router.post(
    '/jobs/:jobId/manual-complete',
    asyncHandler(async (request, response) => {
      const job = await manualCompletePublishJob(getRequestUserId(request), request.params.jobId, request);

      response.json({
        ok: true,
        data: serializePublishJob(job)
      });
    })
  );

  return router;
}

const publishJobInclude = {
  content: true,
  results: {
    include: {
      account: {
        include: {
          platform: true
        }
      },
      platform: true
    },
    orderBy: {
      createdAt: 'asc'
    }
  }
} satisfies Prisma.PublishJobInclude;

const accountInclude = {
  platform: true,
  authorizations: {
    orderBy: {
      updatedAt: 'desc'
    }
  }
} satisfies Prisma.AccountInclude;

async function readCreatePublishJobInput(userId: string, body: Record<string, unknown>) {
  const contentId = readRequiredString(body, 'contentId');
  const accountIds = uniqueStrings(readOptionalStringArray(body, 'accountIds') ?? []);
  const mode = ensureAllowed(readOptionalString(body, 'publishMode', 30) ?? readOptionalString(body, 'mode', 30) ?? 'immediate', 'publishMode', PUBLISH_MODES) as PublishMode;
  const rawScheduledAt = readOptionalDate(body, 'scheduledAt');
  const scheduledAt = resolveScheduledAt(mode, rawScheduledAt);
  const note = readOptionalString(body, 'note', 2000) ?? '';
  const platformPayload = readPlatformPublishPayload(readOptionalRecord(body, 'platformPayload'));

  if (!accountIds.length) {
    throw new HttpError(400, 'At least one accountId is required for publish job');
  }

  const content = await prisma.content.findFirst({
    where: { id: contentId, userId }
  });
  if (!content) throw notFound('Content');

  const accounts = await findOwnedAccounts(userId, accountIds);
  const platformIds = uniqueStrings(accounts.map((account) => account.platformId));
  const platformNames = uniqueStrings(accounts.map((account) => account.platform.name));

  return {
    content,
    accountIds,
    platformIds,
    platformNames,
    mode,
    scheduledAt,
    note,
    platformPayload
  };
}

async function findOwnedAccounts(userId: string, accountIds: readonly string[]): Promise<AccountRecord[]> {
  const accounts = await prisma.account.findMany({
    where: {
      userId,
      id: { in: [...accountIds] },
      status: { not: 'archived' }
    },
    include: accountInclude
  });

  if (accounts.length !== accountIds.length) {
    throw new HttpError(400, 'Some accountIds do not belong to current user or are archived');
  }

  return accountIds.map((accountId) => {
    const account = accounts.find((item) => item.id === accountId);
    if (!account) throw new HttpError(400, `Account ${accountId} is not available`);
    return account;
  });
}

export async function executePublishJobById(
  env: BackendEnv,
  userId: string,
  jobId: string,
  request: Request | undefined,
  action: string
): Promise<PublishJobRecord> {
  const job = await findOwnedPublishJob(userId, jobId);

  if (job.status === 'cancelled') {
    throw new HttpError(400, 'Cancelled publish job cannot be executed');
  }

  if (job.status === 'success') {
    throw new HttpError(400, 'Successful publish job does not need execution');
  }

  await prisma.publishJob.update({
    where: { id: job.id },
    data: {
      status: 'publishing',
      lastError: ''
    }
  });

  try {
    const targets = await resolvePublishTargets(userId, job);
    const payload = readPayloadSnapshot(job.payloadSnapshot);
    const results = await publishTargets(env, targets, payload);
    const finalStatus = resolveJobStatus(results);
    const publishedAt = new Date();

    await prisma.$transaction(async (transaction) => {
      await transaction.publishJobResult.deleteMany({ where: { publishJobId: job.id } });
      await createPublishResults(transaction, job.id, results);
      await transaction.publishJob.update({
        where: { id: job.id },
        data: {
          status: finalStatus,
          lastError: finalStatus === 'failed' ? buildFailureSummary(results) : ''
        }
      });

      if (finalStatus === 'success') {
        await transaction.content.update({
          where: { id: job.contentId },
          data: {
            actualPublishAt: publishedAt,
            status: 'tracking'
          }
        });
      }
    });

    await writePublishOperationLog(request, userId, action, job.id, {
      resultStatus: finalStatus,
      successCount: results.filter((item) => item.status === 'success').length,
      failedCount: results.filter((item) => item.status === 'failed').length,
      skippedCount: results.filter((item) => item.status === 'skipped').length,
      assistedOnlyCount: results.filter((item) => item.assistedOnly).length,
      mockArchitecture: false
    });

    return findOwnedPublishJob(userId, job.id);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown publish execution error';
    const failed = await prisma.publishJob.update({
      where: { id: job.id },
      data: {
        status: 'failed',
        lastError: message
      },
      include: publishJobInclude
    });

    await writePublishOperationLog(request, userId, 'publish.job.execute_failed', job.id, {
      error: message
    });

    return failed;
  }
}

async function retryFailedPublishResults(env: BackendEnv, userId: string, jobId: string, request: Request): Promise<PublishJobRecord> {
  const job = await findOwnedPublishJob(userId, jobId);
  const failedResults = job.results.filter((result) => result.status === 'failed');

  if (!failedResults.length) {
    throw new HttpError(400, 'Publish job has no failed result to retry');
  }

  const failedAccountIds = failedResults.map((result) => result.accountId);
  const targets = await resolvePublishTargets(userId, job, failedAccountIds);
  const payload = readPayloadSnapshot(job.payloadSnapshot);
  const retriedResults = await publishTargets(env, targets, payload);

  await prisma.$transaction(async (transaction) => {
    for (const result of retriedResults) {
      const existing = failedResults.find((item) => item.accountId === result.accountId && item.platformId === result.platformId);
      if (!existing) continue;
      await transaction.publishJobResult.update({
        where: { id: existing.id },
        data: buildResultData(result)
      });
    }

    const refreshedResults = await transaction.publishJobResult.findMany({
      where: { publishJobId: job.id }
    });
    const finalStatus = resolveJobStatus(refreshedResults);
    await transaction.publishJob.update({
      where: { id: job.id },
      data: {
        status: finalStatus,
        retryCount: { increment: 1 },
        lastError: finalStatus === 'failed' ? buildFailureSummary(refreshedResults) : ''
      }
    });

    if (finalStatus === 'success') {
      await transaction.content.update({
        where: { id: job.contentId },
        data: {
          actualPublishAt: new Date(),
          status: 'tracking'
        }
      });
    }
  });

  await writeOperationLog(request, 'publish.job.retry', 'PublishJob', job.id, {
    retriedCount: retriedResults.length,
    mockArchitecture: false
  });

  return findOwnedPublishJob(userId, job.id);
}

async function manualCompletePublishJob(userId: string, jobId: string, request: Request): Promise<PublishJobRecord> {
  const job = await findOwnedPublishJob(userId, jobId);

  if (job.status === 'cancelled') {
    throw new HttpError(400, 'Cancelled publish job cannot be manually completed');
  }

  const now = new Date();

  await prisma.$transaction(async (transaction) => {
    if (job.results.length === 0) {
      const targets = await resolvePublishTargets(userId, job);
      await transaction.publishJobResult.createMany({
        data: targets.map((target) => ({
          publishJobId: job.id,
          accountId: target.account.id,
          platformId: target.platform.id,
          status: 'success',
          platformPostId: `manual-${job.id}-${target.account.id}`,
          publishUrl: '',
          errorCode: '',
          errorMessage: '用户已通过辅助发布流程手动标记为已发布。',
          publishedAt: now
        }))
      });
    } else {
      await transaction.publishJobResult.updateMany({
        where: {
          publishJobId: job.id,
          status: { in: ['failed', 'skipped'] }
        },
        data: {
          status: 'success',
          errorCode: '',
          errorMessage: '用户已通过辅助发布流程手动标记为已发布。',
          publishedAt: now
        }
      });
    }

    await transaction.publishJob.update({
      where: { id: job.id },
      data: {
        status: 'success',
        lastError: ''
      }
    });
    await transaction.content.update({
      where: { id: job.contentId },
      data: {
        actualPublishAt: now,
        status: 'tracking'
      }
    });
  });

  await writeOperationLog(request, 'publish.job.manual_complete', 'PublishJob', job.id, {
    mockArchitecture: false
  });

  return findOwnedPublishJob(userId, job.id);
}

async function resolvePublishTargets(userId: string, job: PublishJobRecord, accountIdSubset?: readonly string[]): Promise<PublishTarget[]> {
  const accountIds = accountIdSubset ? uniqueStrings(accountIdSubset) : readStringArray(job.accountIds);
  const accounts = await findOwnedAccounts(userId, accountIds);
  const integrations = await prisma.platformIntegration.findMany({
    where: {
      platformId: { in: uniqueStrings(accounts.map((account) => account.platformId)) },
      enabled: true
    }
  });

  return accounts.map((account) => ({
    content: job.content,
    account,
    platform: account.platform,
    authorization: account.authorizations.find((item) => item.platformId === account.platformId) ?? null,
    integration: integrations.find((item) => item.platformId === account.platformId) ?? null
  }));
}

async function publishTargets(
  env: BackendEnv,
  targets: readonly PublishTarget[],
  payload: PublishPayloadSnapshot
): Promise<PublishAttemptResult[]> {
  const results: PublishAttemptResult[] = [];

  for (const target of targets) {
    if (target.platform.code !== 'douyin') {
      const [result] = await adapter.publish([target]);
      if (result) results.push(result);
      continue;
    }

    results.push(await publishDouyinTarget(env, target, payload));
  }

  return results;
}

async function publishDouyinTarget(
  env: BackendEnv,
  target: PublishTarget,
  payload: PublishPayloadSnapshot
): Promise<PublishAttemptResult> {
  const douyinAdapter = createDouyinPlatformAdapter(env);
  const authorization = target.authorization;

  if (!authorization || authorization.status !== 'authorized') {
    return failedPublishResult(target, 'AUTHORIZATION_REQUIRED', '请先完成抖音 OAuth 授权或重新授权。');
  }

  const storedTokens = await readEncryptedTokens(authorization.id, env.tokenEncryptionKey);

  if (!storedTokens) {
    return failedPublishResult(target, 'TOKEN_VAULT_EMPTY', 'TokenVault 中没有可用的抖音 Token，请重新授权。');
  }

  let accessToken = storedTokens.accessToken;
  let scopes = readStringArray(authorization.scope);

  if (isExpired(authorization.accessTokenExpiresAt)) {
    const refreshed = await douyinAdapter.refresh(storedTokens.refreshToken);
    accessToken = refreshed.accessToken;
    scopes = refreshed.scope.length ? [...refreshed.scope] : scopes;
    await prisma.accountAuthorization.update({
      where: { id: authorization.id },
      data: {
        openId: refreshed.openId,
        platformAccountId: refreshed.openId,
        scope: stringifyJson(scopes, []),
        status: 'authorized',
        accessTokenExpiresAt: refreshed.accessTokenExpiresAt,
        refreshTokenExpiresAt: refreshed.refreshTokenExpiresAt,
        lastRefreshAt: new Date(),
        lastError: ''
      }
    });
    await storeEncryptedTokens(authorization.id, refreshed.accessToken, refreshed.refreshToken, env.tokenEncryptionKey);
  }

  const manualVideoId = payload.platformPayload.douyin?.videoId ?? '';
  const basePublishInput = {
    accountId: target.account.id,
    platformId: target.platform.id,
    openId: authorization.openId,
    accessToken,
    authorizationScopes: scopes,
    text: target.content.script || target.content.title
  };

  if (manualVideoId) {
    return douyinAdapter.publish({
      ...basePublishInput,
      videoId: manualVideoId
    });
  }

  const videoAsset = await resolveDouyinVideoAsset(target.content.userId, target.content.id);
  if (!videoAsset) {
    return assistedPublishResult(target, 'DOUYIN_VIDEO_FILE_REQUIRED', '内容未关联可上传的视频素材，已转为辅助发布。');
  }

  return douyinAdapter.uploadAndPublish({
    ...basePublishInput,
    video: videoAsset
  });
}

async function createPublishResults(
  transaction: Prisma.TransactionClient,
  jobId: string,
  results: readonly PublishAttemptResult[]
): Promise<void> {
  if (!results.length) return;

  await transaction.publishJobResult.createMany({
    data: results.map((result) => ({
      publishJobId: jobId,
      ...buildResultData(result)
    }))
  });
}

function buildResultData(result: PublishAttemptResult): PublishResultWriteData {
  return {
    accountId: result.accountId,
    platformId: result.platformId,
    status: result.status,
    platformPostId: result.platformPostId,
    publishUrl: result.publishUrl,
    errorCode: result.errorCode,
    errorMessage: result.errorMessage || result.message,
    assistedOnly: result.assistedOnly,
    publishedAt: result.publishedAt
  };
}

async function syncContentAccounts(
  transaction: Prisma.TransactionClient,
  contentId: string,
  accountIds: readonly string[]
): Promise<void> {
  await transaction.contentAccount.deleteMany({ where: { contentId } });
  await transaction.contentAccount.createMany({
    data: accountIds.map((accountId) => ({
      contentId,
      accountId
    }))
  });
}

async function updateContentForPublishPlan(
  transaction: Prisma.TransactionClient,
  contentId: string,
  mode: PublishMode,
  scheduledAt: Date | null
): Promise<void> {
  const data: Prisma.ContentUncheckedUpdateInput = {};

  if (mode === 'scheduled') {
    data.plannedPublishAt = scheduledAt;
    data.status = 'scheduled';
  }

  if (Object.keys(data).length > 0) {
    await transaction.content.update({
      where: { id: contentId },
      data
    });
  }
}

async function findOwnedPublishJob(userId: string, jobId: string): Promise<PublishJobRecord> {
  const job = await prisma.publishJob.findFirst({
    where: { id: jobId, userId },
    include: publishJobInclude
  });

  if (!job) throw notFound('PublishJob');
  return job;
}

function serializePublishJob(job: PublishJobRecord) {
  const payload = readPayloadSnapshot(job.payloadSnapshot);
  const resultLogs = job.results.map((result) => ({
    id: result.id,
    accountId: result.accountId,
    accountName: result.account.name,
    platform: result.platform.name,
    status: result.status,
    assistedOnly: result.assistedOnly,
    message: result.status === 'success'
      ? result.errorMessage || '发布成功。'
      : result.errorMessage || '发布未完成。',
    publishUrl: result.publishUrl,
    publishedAt: result.publishedAt?.toISOString() ?? ''
  }));

  return {
    id: job.id,
    contentId: job.contentId,
    accountIds: readStringArray(job.accountIds),
    platforms: resultLogs.length ? uniqueStrings(resultLogs.map((item) => item.platform)) : payload.platforms,
    publishMode: normalizePublishMode(job.mode),
    scheduledAt: job.scheduledAt?.toISOString() ?? '',
    status: normalizePublishStatus(job.status),
    note: payload.note,
    resultLogs,
    createdAt: job.createdAt.toISOString(),
    updatedAt: job.updatedAt.toISOString()
  };
}

function resolveScheduledAt(mode: PublishMode, value: Date | null | undefined): Date | null {
  if (mode === 'scheduled') {
    if (!(value instanceof Date)) {
      throw new HttpError(400, 'scheduledAt is required for scheduled publish job');
    }
    return value;
  }

  return value instanceof Date ? value : new Date();
}

function resolveJobStatus(results: readonly { status: string }[]): PublishJobStatus {
  if (!results.length) return 'pending';
  if (results.some((result) => result.status === 'failed')) return 'failed';
  if (results.every((result) => result.status === 'skipped')) return 'pending';
  return 'success';
}

function buildFailureSummary(results: readonly { status: string; errorMessage?: string }[]): string {
  return results
    .filter((result) => result.status === 'failed')
    .map((result) => result.errorMessage || 'Unknown publish failure')
    .join('；');
}

function readPayloadSnapshot(value: string): PublishPayloadSnapshot {
  const parsed = parseJsonValue(value, {});
  if (!isRecord(parsed)) {
    return emptyPayloadSnapshot();
  }

  const platformsValue = parsed.platforms;
  const platforms = Array.isArray(platformsValue)
    ? platformsValue.filter((item): item is string => typeof item === 'string')
    : [];

  return {
    note: typeof parsed.note === 'string' ? parsed.note : '',
    contentTitle: typeof parsed.contentTitle === 'string' ? parsed.contentTitle : '',
    platforms,
    mockArchitecture: parsed.mockArchitecture === true,
    platformPayload: readPlatformPublishPayload(isRecord(parsed.platformPayload) ? parsed.platformPayload : undefined)
  };
}

function emptyPayloadSnapshot(): PublishPayloadSnapshot {
  return {
    note: '',
    contentTitle: '',
    platforms: [],
    mockArchitecture: false,
    platformPayload: {}
  };
}

function readPlatformPublishPayload(value: Record<string, unknown> | undefined): PlatformPublishPayload {
  if (!value) return {};
  const douyin = isRecord(value.douyin) ? value.douyin : undefined;
  const videoId = typeof douyin?.videoId === 'string' ? douyin.videoId.trim() : '';

  return videoId ? { douyin: { videoId } } : {};
}

function failedPublishResult(target: PublishTarget, errorCode: string, message: string): PublishAttemptResult {
  return {
    accountId: target.account.id,
    platformId: target.platform.id,
    status: 'failed',
    message,
    platformPostId: '',
    publishUrl: '',
    errorCode,
    errorMessage: message,
    assistedOnly: false,
    publishedAt: null
  };
}

function assistedPublishResult(target: PublishTarget, errorCode: string, message: string): PublishAttemptResult {
  return {
    accountId: target.account.id,
    platformId: target.platform.id,
    status: 'skipped',
    message,
    platformPostId: '',
    publishUrl: '',
    errorCode,
    errorMessage: message,
    assistedOnly: true,
    publishedAt: null
  };
}

async function resolveDouyinVideoAsset(
  userId: string,
  contentId: string
): Promise<{ filename: string; contentType: string; data: Uint8Array } | null> {
  const material = await prisma.material.findFirst({
    where: {
      userId,
      sourceUrl: {
        not: ''
      },
      contents: {
        some: {
          contentId
        }
      },
      OR: [
        { type: { contains: '视频' } },
        { type: { contains: 'video' } },
        { sourceUrl: { contains: '.mp4' } },
        { sourceUrl: { contains: '.mov' } },
        { sourceUrl: { contains: '.avi' } }
      ]
    },
    orderBy: {
      updatedAt: 'desc'
    }
  });

  if (!material) return null;
  return readVideoAsset(material.sourceUrl, material.name);
}

async function readVideoAsset(sourceUrl: string, fallbackName: string): Promise<{ filename: string; contentType: string; data: Uint8Array } | null> {
  const value = sourceUrl.trim();
  if (!value) return null;

  if (value.startsWith('http://') || value.startsWith('https://')) {
    const response = await fetch(value);
    if (!response.ok) {
      throw new Error(`Failed to download video material. URL: ${value}. Status: ${response.status}`);
    }

    const contentType = normalizeVideoContentType(response.headers.get('content-type') ?? '', value);
    const data = new Uint8Array(await response.arrayBuffer());
    return {
      filename: filenameFromUrl(value, fallbackName),
      contentType,
      data
    };
  }

  if (value.startsWith('file://')) {
    const filePath = fileURLToPath(value);
    const data = await readFile(filePath);
    return {
      filename: filenameFromUrl(value, fallbackName),
      contentType: normalizeVideoContentType('', filePath),
      data
    };
  }

  return null;
}

function normalizeVideoContentType(value: string, source: string): string {
  const normalized = value.split(';')[0]?.trim().toLowerCase();
  if (normalized?.startsWith('video/')) return normalized;

  const extension = extname(source).toLowerCase();
  if (extension === '.mp4' || extension === '.m4v') return 'video/mp4';
  if (extension === '.mov') return 'video/quicktime';
  if (extension === '.avi') return 'video/x-msvideo';
  return 'application/octet-stream';
}

function filenameFromUrl(value: string, fallbackName: string): string {
  try {
    const url = new URL(value);
    const pathname = url.protocol === 'file:' ? fileURLToPath(url) : url.pathname;
    const filename = pathname.split(/[\\/]/).filter(Boolean).at(-1);
    if (filename) return filename;
  } catch {
    const filename = value.split(/[\\/]/).filter(Boolean).at(-1);
    if (filename) return filename;
  }

  return `${fallbackName || 'douyin-video'}.mp4`;
}

async function writePublishOperationLog(
  request: Request | undefined,
  userId: string,
  action: string,
  publishJobId: string,
  metadata: Record<string, unknown>
): Promise<void> {
  if (request) {
    await writeOperationLog(request, action, 'PublishJob', publishJobId, metadata);
    return;
  }

  await prisma.operationLog.create({
    data: {
      userId,
      action,
      resourceType: 'PublishJob',
      resourceId: publishJobId,
      ip: '',
      userAgent: 'publish-job-worker',
      metadata: stringifyJson(metadata, {})
    }
  });
}

function isExpired(value: Date | null): boolean {
  if (!value) return true;
  return value.getTime() <= Date.now();
}

function normalizePublishMode(value: string): PublishMode {
  return value === 'scheduled' ? 'scheduled' : 'immediate';
}

function normalizePublishStatus(value: string): PublishJobStatus {
  return PUBLISH_JOB_STATUSES.includes(value as PublishJobStatus) ? (value as PublishJobStatus) : 'pending';
}

function readStringArray(value: string): string[] {
  const parsed = parseJsonValue(value, []);
  if (!Array.isArray(parsed)) return [];
  return uniqueStrings(parsed.filter((item): item is string => typeof item === 'string'));
}

function uniqueStrings(values: readonly string[]): string[] {
  return Array.from(new Set(values.map((value) => value.trim()).filter(Boolean)));
}

function readQueryString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}
