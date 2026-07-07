import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import type { BackendEnv } from '../../config/env.js';
import { asyncHandler, HttpError, notFound } from '../../shared/errors.js';
import { prisma } from '../../shared/prisma.js';
import { getRequestUserId, requireUserId } from '../../shared/request-context.js';
import { ensureAllowed, readBody, readOptionalString, readOptionalStringArray, readRequiredString } from '../../shared/validation.js';
import { buildContentDraftPrompt } from './ai-prompt.js';
import { normalizeAiDraft } from './ai-draft-normalizer.js';
import {
  AI_CONTENT_TYPES,
  AI_LENGTHS,
  AI_PLATFORMS,
  AI_TONES,
  type AiContentDraftRequest,
  type AiGenerateContentDraftResponse,
  type AiModelClient,
  type AiStatus
} from './ai-types.js';
import { GeminiClient } from './gemini-client.js';
import { TongyiClient } from './tongyi-client.js';

export function createAiRouter(env: BackendEnv): Router {
  const router = Router();
  const client = createAiModelClient(env);

  router.use(requireUserId);

  router.get(
    '/status',
    asyncHandler(async (request, response) => {
      const userId = getRequestUserId(request);
      const usedToday = await countTodayAiGenerations(userId);
      response.json({
        ok: true,
        data: buildAiStatus(env, usedToday)
      });
    })
  );

  router.post(
    '/generate-content-draft',
    asyncHandler(async (request, response) => {
      const userId = getRequestUserId(request);
      const input = readGenerateContentDraftRequest(readBody(request.body));

      const missingConfig = getMissingAiConfig(env);
      if (!env.aiFeatureEnabled || missingConfig.length > 0) {
        throw new HttpError(503, '平台 AI 服务未配置，请联系管理员');
      }

      const usedToday = await countTodayAiGenerations(userId);
      if (usedToday >= env.aiDailyLimitPerUser) {
        throw new HttpError(429, '今日 AI 生成次数已用完，请明天再试。');
      }

      const history = await createHistory(userId, input, 'failed');

      try {
        const draft = await generateDraft(input, client);
        await updateHistoryStatus(history.id, 'success', '');

        response.json({
          ok: true,
          data: {
            ...draft,
            generationId: history.id,
            remainingToday: Math.max(env.aiDailyLimitPerUser - usedToday - 1, 0)
          } satisfies AiGenerateContentDraftResponse
        });
      } catch (error) {
        const message = error instanceof HttpError ? error.message : '生成失败，请稍后重试。';
        await updateHistoryStatus(history.id, 'failed', message.slice(0, 500));
        throw error;
      }
    })
  );

  router.post(
    '/generations/:historyId/adopt',
    asyncHandler(async (request, response) => {
      const userId = getRequestUserId(request);
      const history = await findHistoryForUser(request.params.historyId, userId);

      if (!history) {
        throw notFound('AI generation history');
      }

      await markHistoryAdopted(history.id);

      response.json({
        ok: true,
        data: { adopted: true }
      });
    })
  );

  return router;
}

export async function generateDraft(input: AiContentDraftRequest, client: AiModelClient) {
  const prompt = buildContentDraftPrompt(input);
  const rawDraft = await client.generateJson(prompt);
  return normalizeAiDraft(rawDraft);
}

export function buildAiStatus(env: BackendEnv, usedToday: number): AiStatus {
  const missingConfig = getMissingAiConfig(env);
  const configured = missingConfig.length === 0;
  const enabled = env.aiFeatureEnabled && configured;
  return {
    enabled,
    configured,
    provider: env.aiProvider,
    model: env.aiModel,
    missingConfig,
    dailyLimitPerUser: env.aiDailyLimitPerUser,
    usedToday,
    remainingToday: Math.max(env.aiDailyLimitPerUser - usedToday, 0),
    message: enabled ? 'AI 可用' : '平台 AI 服务未配置，请联系管理员'
  };
}

function createAiModelClient(env: BackendEnv): AiModelClient {
  if (env.aiProvider === 'tongyi') {
    return new TongyiClient({
      apiKey: env.aiApiKey,
      model: env.aiModel,
      baseUrl: env.aiBaseUrl
    });
  }

  return new GeminiClient({
    apiKey: env.aiApiKey,
    model: env.aiModel,
    baseUrl: env.aiBaseUrl,
    proxyUrl: env.aiHttpProxy
  });
}

function getMissingAiConfig(env: BackendEnv): string[] {
  const missing: string[] = [];
  if (!env.aiFeatureEnabled) missing.push('AI_FEATURE_ENABLED');
  if (!env.aiApiKey) missing.push('AI_API_KEY');
  if (!env.aiModel) missing.push('AI_MODEL');
  return missing;
}

function readGenerateContentDraftRequest(body: Record<string, unknown>): AiContentDraftRequest {
  return {
    topicId: readOptionalString(body, 'topicId', 100),
    contentId: readOptionalString(body, 'contentId', 100),
    topicTitle: readRequiredString(body, 'topicTitle', 200),
    tags: readOptionalStringArray(body, 'tags', 40),
    targetAudience: readOptionalString(body, 'targetAudience', 500),
    painPoint: readOptionalString(body, 'painPoint', 800),
    contentAngle: readOptionalString(body, 'contentAngle', 800),
    platform: ensureAllowed(readRequiredString(body, 'platform', 60), 'platform', AI_PLATFORMS) as AiContentDraftRequest['platform'],
    contentType: ensureAllowed(readRequiredString(body, 'contentType', 60), 'contentType', AI_CONTENT_TYPES) as AiContentDraftRequest['contentType'],
    tone: readAllowedOptional(body, 'tone', AI_TONES),
    length: readAllowedOptional(body, 'length', AI_LENGTHS),
    extraRequirements: readOptionalString(body, 'extraRequirements', 1000)
  };
}

function readAllowedOptional<TValue extends string>(
  body: Record<string, unknown>,
  field: string,
  allowed: readonly TValue[]
): TValue | undefined {
  const value = readOptionalString(body, field, 60);
  if (value === undefined) return undefined;
  return ensureAllowed(value, field, allowed) as TValue;
}

async function createHistory(userId: string, input: AiContentDraftRequest, status: 'success' | 'failed'): Promise<{ id: string }> {
  const id = randomUUID();
  try {
    await ensureAiHistoryTable();
    await prisma.$executeRaw`
      INSERT INTO "AiGenerationHistory" (
        "id",
        "userId",
        "topicId",
        "contentId",
        "platform",
        "contentType",
        "tone",
        "length",
        "adopted",
        "status",
        "errorMessage",
        "createdAt"
      )
      VALUES (
        ${id},
        ${userId},
        ${input.topicId ?? null},
        ${input.contentId ?? null},
        ${input.platform},
        ${input.contentType},
        ${input.tone ?? ''},
        ${input.length ?? ''},
        ${false},
        ${status},
        ${''},
        ${new Date().toISOString()}
      )
    `;
  } catch (error) {
    console.error('Failed to write AI generation history', {
      userId,
      platform: input.platform,
      contentType: input.contentType,
      message: error instanceof Error ? error.message : String(error)
    });
    return { id: `unrecorded-${id}` };
  }
  return { id };
}

async function countTodayAiGenerations(userId: string): Promise<number> {
  if (!(await hasAiHistoryTable())) {
    return 0;
  }
  const now = new Date();
  const startOfDay = new Date(now);
  startOfDay.setHours(0, 0, 0, 0);
  const rows = await prisma.$queryRaw<Array<{ count: bigint | number }>>`
    SELECT COUNT(*) AS count
    FROM "AiGenerationHistory"
    WHERE "userId" = ${userId}
      AND "createdAt" >= ${startOfDay.toISOString()}
  `;
  return Number(rows[0]?.count ?? 0);
}

async function hasAiHistoryTable(): Promise<boolean> {
  const rows = await prisma.$queryRaw<Array<{ name: string }>>`
    SELECT name
    FROM sqlite_master
    WHERE type = 'table'
      AND name = 'AiGenerationHistory'
    LIMIT 1
  `;
  return rows.length > 0;
}

async function findHistoryForUser(historyId: string, userId: string): Promise<{ id: string } | null> {
  await ensureAiHistoryTable();
  const rows = await prisma.$queryRaw<Array<{ id: string }>>`
    SELECT "id"
    FROM "AiGenerationHistory"
    WHERE "id" = ${historyId}
      AND "userId" = ${userId}
    LIMIT 1
  `;
  return rows[0] ?? null;
}

async function updateHistoryStatus(historyId: string, status: 'success' | 'failed', errorMessage: string): Promise<void> {
  if (historyId.startsWith('unrecorded-')) return;
  await ensureAiHistoryTable();
  await prisma.$executeRaw`
    UPDATE "AiGenerationHistory"
    SET "status" = ${status},
        "errorMessage" = ${errorMessage}
    WHERE "id" = ${historyId}
  `;
}

async function markHistoryAdopted(historyId: string): Promise<void> {
  if (historyId.startsWith('unrecorded-')) return;
  await ensureAiHistoryTable();
  await prisma.$executeRaw`
    UPDATE "AiGenerationHistory"
    SET "adopted" = ${true}
    WHERE "id" = ${historyId}
  `;
}

let aiHistoryTablePromise: Promise<void> | null = null;

function ensureAiHistoryTable(): Promise<void> {
  if (!aiHistoryTablePromise) {
    aiHistoryTablePromise = createAiHistoryTable();
  }
  return aiHistoryTablePromise;
}

async function createAiHistoryTable(): Promise<void> {
  await prisma.$executeRawUnsafe('PRAGMA journal_mode=OFF');
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "AiGenerationHistory" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "userId" TEXT NOT NULL,
      "topicId" TEXT,
      "contentId" TEXT,
      "platform" TEXT NOT NULL,
      "contentType" TEXT NOT NULL,
      "tone" TEXT NOT NULL DEFAULT '',
      "length" TEXT NOT NULL DEFAULT '',
      "adopted" BOOLEAN NOT NULL DEFAULT false,
      "status" TEXT NOT NULL,
      "errorMessage" TEXT NOT NULL DEFAULT '',
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await prisma.$executeRawUnsafe('CREATE INDEX IF NOT EXISTS "AiGenerationHistory_userId_createdAt_idx" ON "AiGenerationHistory" ("userId", "createdAt")');
  await prisma.$executeRawUnsafe('CREATE INDEX IF NOT EXISTS "AiGenerationHistory_contentId_idx" ON "AiGenerationHistory" ("contentId")');
  await prisma.$executeRawUnsafe('CREATE INDEX IF NOT EXISTS "AiGenerationHistory_topicId_idx" ON "AiGenerationHistory" ("topicId")');
}
