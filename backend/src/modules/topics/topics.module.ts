import type { Prisma, Topic } from '@prisma/client';
import { Router } from 'express';
import { asyncHandler, notFound } from '../../shared/errors.js';
import { sendModuleStatus } from '../../shared/http.js';
import { writeOperationLog } from '../../shared/operation-log.js';
import { readPagination } from '../../shared/pagination.js';
import { prisma } from '../../shared/prisma.js';
import { getRequestUserId, requireUserId } from '../../shared/request-context.js';
import {
  ensureAllowed,
  parseJsonValue,
  readBody,
  readOptionalRecord,
  readOptionalString,
  readOptionalStringArray,
  readRequiredString,
  stringifyJson
} from '../../shared/validation.js';

const TOPIC_STAGES = ['idea', 'validating', 'validated', 'scheduled', 'paused', 'abandoned'] as const;

export function createTopicsRouter(): Router {
  const router = Router();

  router.get('/status', (_request, response) => {
    sendModuleStatus(response, 'topics');
  });

  router.use(requireUserId);

  router.get(
    '/',
    asyncHandler(async (request, response) => {
      const userId = getRequestUserId(request);
      const { skip, take } = readPagination(request);
      const stage = readQueryString(request.query.stage);
      const keyword = readQueryString(request.query.keyword);
      const conditions: Prisma.TopicWhereInput[] = [{ userId }];

      if (stage) {
        conditions.push({ stage });
      }

      if (keyword) {
        conditions.push({
          OR: [
            { title: { contains: keyword } },
            { targetAudience: { contains: keyword } },
            { audiencePainPoint: { contains: keyword } },
            { contentAngle: { contains: keyword } }
          ]
        });
      }

      const where: Prisma.TopicWhereInput = { AND: conditions };
      const [items, total] = await Promise.all([
        prisma.topic.findMany({ where, skip, take, orderBy: { updatedAt: 'desc' } }),
        prisma.topic.count({ where })
      ]);

      response.json({
        ok: true,
        data: {
          items: items.map(serializeTopic),
          total
        }
      });
    })
  );

  router.post(
    '/',
    asyncHandler(async (request, response) => {
      const userId = getRequestUserId(request);
      const body = readBody(request.body);
      const topic = await prisma.topic.create({
        data: buildTopicCreateData(userId, body)
      });

      await writeOperationLog(request, 'topic.create', 'Topic', topic.id);

      response.status(201).json({
        ok: true,
        data: serializeTopic(topic)
      });
    })
  );

  router.get(
    '/:topicId',
    asyncHandler(async (request, response) => {
      const topic = await findOwnedTopic(getRequestUserId(request), request.params.topicId);

      response.json({
        ok: true,
        data: serializeTopic(topic)
      });
    })
  );

  router.patch(
    '/:topicId',
    asyncHandler(async (request, response) => {
      const userId = getRequestUserId(request);
      await findOwnedTopic(userId, request.params.topicId);
      const body = readBody(request.body);
      const topic = await prisma.topic.update({
        where: { id: request.params.topicId },
        data: buildTopicUpdateData(body)
      });

      await writeOperationLog(request, 'topic.update', 'Topic', topic.id);

      response.json({
        ok: true,
        data: serializeTopic(topic)
      });
    })
  );

  router.delete(
    '/:topicId',
    asyncHandler(async (request, response) => {
      const userId = getRequestUserId(request);
      await findOwnedTopic(userId, request.params.topicId);

      const topic = await prisma.$transaction(async (transaction) => {
        await transaction.content.updateMany({
          where: { userId, topicId: request.params.topicId },
          data: { topicId: null }
        });
        await transaction.review.updateMany({
          where: { userId, topicId: request.params.topicId },
          data: { topicId: null }
        });
        await transaction.materialTopic.deleteMany({
          where: { topicId: request.params.topicId }
        });

        return transaction.topic.delete({
          where: { id: request.params.topicId }
        });
      });

      await writeOperationLog(request, 'topic.delete', 'Topic', topic.id);

      response.json({
        ok: true,
        data: serializeTopic(topic)
      });
    })
  );

  return router;
}

function buildTopicCreateData(userId: string, body: Record<string, unknown>): Prisma.TopicUncheckedCreateInput {
  const stage = ensureAllowed(readOptionalString(body, 'stage', 30) ?? 'idea', 'stage', TOPIC_STAGES);

  return {
    userId,
    title: readRequiredString(body, 'title', 200),
    stage,
    type: readOptionalString(body, 'type', 60) ?? '',
    targetAudience: readOptionalString(body, 'targetAudience', 500) ?? '',
    audiencePainPoint: readOptionalString(body, 'audiencePainPoint', 800) ?? '',
    contentAngle: readOptionalString(body, 'contentAngle', 800) ?? '',
    expectedInteraction: readOptionalString(body, 'expectedInteraction', 800) ?? '',
    platformIds: stringifyJson(readOptionalStringArray(body, 'platformIds') ?? [], []),
    accountIds: stringifyJson(readOptionalStringArray(body, 'accountIds') ?? [], []),
    score: stringifyJson(readOptionalRecord(body, 'score') ?? {}, {}),
    referenceLinks: stringifyJson(readOptionalStringArray(body, 'referenceLinks', 500) ?? [], [])
  };
}

function buildTopicUpdateData(body: Record<string, unknown>): Prisma.TopicUncheckedUpdateInput {
  const data: Prisma.TopicUncheckedUpdateInput = {};
  const title = readOptionalString(body, 'title', 200);
  const stage = readOptionalString(body, 'stage', 30);
  const type = readOptionalString(body, 'type', 60);
  const targetAudience = readOptionalString(body, 'targetAudience', 500);
  const audiencePainPoint = readOptionalString(body, 'audiencePainPoint', 800);
  const contentAngle = readOptionalString(body, 'contentAngle', 800);
  const expectedInteraction = readOptionalString(body, 'expectedInteraction', 800);
  const platformIds = readOptionalStringArray(body, 'platformIds');
  const accountIds = readOptionalStringArray(body, 'accountIds');
  const score = readOptionalRecord(body, 'score');
  const referenceLinks = readOptionalStringArray(body, 'referenceLinks', 500);

  if (title !== undefined) data.title = title;
  if (stage !== undefined) data.stage = ensureAllowed(stage, 'stage', TOPIC_STAGES);
  if (type !== undefined) data.type = type;
  if (targetAudience !== undefined) data.targetAudience = targetAudience;
  if (audiencePainPoint !== undefined) data.audiencePainPoint = audiencePainPoint;
  if (contentAngle !== undefined) data.contentAngle = contentAngle;
  if (expectedInteraction !== undefined) data.expectedInteraction = expectedInteraction;
  if (platformIds !== undefined) data.platformIds = stringifyJson(platformIds, []);
  if (accountIds !== undefined) data.accountIds = stringifyJson(accountIds, []);
  if (score !== undefined) data.score = stringifyJson(score, {});
  if (referenceLinks !== undefined) data.referenceLinks = stringifyJson(referenceLinks, []);

  return data;
}

function serializeTopic(topic: Topic) {
  return {
    ...topic,
    platformIds: parseJsonValue(topic.platformIds, []),
    accountIds: parseJsonValue(topic.accountIds, []),
    score: parseJsonValue(topic.score, {}),
    referenceLinks: parseJsonValue(topic.referenceLinks, [])
  };
}

async function findOwnedTopic(userId: string, topicId: string): Promise<Topic> {
  const topic = await prisma.topic.findFirst({
    where: { id: topicId, userId }
  });

  if (!topic) {
    throw notFound('Topic');
  }

  return topic;
}

function readQueryString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}
