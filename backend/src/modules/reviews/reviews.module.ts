import type { Prisma, Review } from '@prisma/client';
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
  readOptionalString,
  readOptionalStringArray,
  readRequiredString,
  stringifyJson
} from '../../shared/validation.js';

const REVIEW_TYPES = ['hit', 'failure', 'experience', 'sop'] as const;

export function createReviewsRouter(): Router {
  const router = Router();

  router.get('/status', (_request, response) => {
    sendModuleStatus(response, 'reviews');
  });

  router.use(requireUserId);

  router.get(
    '/',
    asyncHandler(async (request, response) => {
      const userId = getRequestUserId(request);
      const { skip, take } = readPagination(request);
      const type = readQueryString(request.query.type);
      const accountId = readQueryString(request.query.accountId);
      const keyword = readQueryString(request.query.keyword);
      const conditions: Prisma.ReviewWhereInput[] = [{ userId }];

      if (type) {
        conditions.push({ type });
      }

      if (accountId) {
        conditions.push({ accountId });
      }

      if (keyword) {
        conditions.push({
          OR: [
            { title: { contains: keyword } },
            { reason: { contains: keyword } },
            { reusableExperience: { contains: keyword } },
            { nextOptimization: { contains: keyword } }
          ]
        });
      }

      const where: Prisma.ReviewWhereInput = { AND: conditions };
      const [items, total] = await Promise.all([
        prisma.review.findMany({
          where,
          skip,
          take,
          orderBy: { updatedAt: 'desc' }
        }),
        prisma.review.count({ where })
      ]);

      response.json({
        ok: true,
        data: {
          items: items.map(serializeReview),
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
      await validateRelations(userId, body);

      const review = await prisma.review.create({
        data: buildReviewCreateData(userId, body)
      });

      await writeOperationLog(request, 'review.create', 'Review', review.id);

      response.status(201).json({
        ok: true,
        data: serializeReview(review)
      });
    })
  );

  router.get(
    '/:reviewId',
    asyncHandler(async (request, response) => {
      const review = await findOwnedReview(getRequestUserId(request), request.params.reviewId);

      response.json({
        ok: true,
        data: serializeReview(review)
      });
    })
  );

  router.patch(
    '/:reviewId',
    asyncHandler(async (request, response) => {
      const userId = getRequestUserId(request);
      await findOwnedReview(userId, request.params.reviewId);
      const body = readBody(request.body);
      await validateRelations(userId, body);

      const review = await prisma.review.update({
        where: { id: request.params.reviewId },
        data: buildReviewUpdateData(body)
      });

      await writeOperationLog(request, 'review.update', 'Review', review.id);

      response.json({
        ok: true,
        data: serializeReview(review)
      });
    })
  );

  router.delete(
    '/:reviewId',
    asyncHandler(async (request, response) => {
      const userId = getRequestUserId(request);
      await findOwnedReview(userId, request.params.reviewId);
      const review = await prisma.review.delete({
        where: { id: request.params.reviewId }
      });

      await writeOperationLog(request, 'review.delete', 'Review', review.id);

      response.json({
        ok: true,
        data: serializeReview(review)
      });
    })
  );

  return router;
}

function buildReviewCreateData(userId: string, body: Record<string, unknown>): Prisma.ReviewUncheckedCreateInput {
  return {
    userId,
    contentId: readOptionalString(body, 'contentId') ?? null,
    topicId: readOptionalString(body, 'topicId') ?? null,
    accountId: readOptionalString(body, 'accountId') ?? null,
    type: ensureAllowed(readRequiredString(body, 'type', 30), 'type', REVIEW_TYPES),
    title: readRequiredString(body, 'title', 200),
    reason: readOptionalString(body, 'reason', 2000) ?? '',
    reusableExperience: readOptionalString(body, 'reusableExperience', 2000) ?? '',
    nextOptimization: readOptionalString(body, 'nextOptimization', 2000) ?? '',
    tags: stringifyJson(readOptionalStringArray(body, 'tags') ?? [], [])
  };
}

function buildReviewUpdateData(body: Record<string, unknown>): Prisma.ReviewUncheckedUpdateInput {
  const data: Prisma.ReviewUncheckedUpdateInput = {};
  const contentId = readOptionalString(body, 'contentId');
  const topicId = readOptionalString(body, 'topicId');
  const accountId = readOptionalString(body, 'accountId');
  const type = readOptionalString(body, 'type', 30);
  const title = readOptionalString(body, 'title', 200);
  const reason = readOptionalString(body, 'reason', 2000);
  const reusableExperience = readOptionalString(body, 'reusableExperience', 2000);
  const nextOptimization = readOptionalString(body, 'nextOptimization', 2000);
  const tags = readOptionalStringArray(body, 'tags');

  if (contentId !== undefined) data.contentId = contentId || null;
  if (topicId !== undefined) data.topicId = topicId || null;
  if (accountId !== undefined) data.accountId = accountId || null;
  if (type !== undefined) data.type = ensureAllowed(type, 'type', REVIEW_TYPES);
  if (title !== undefined) data.title = title;
  if (reason !== undefined) data.reason = reason;
  if (reusableExperience !== undefined) data.reusableExperience = reusableExperience;
  if (nextOptimization !== undefined) data.nextOptimization = nextOptimization;
  if (tags !== undefined) data.tags = stringifyJson(tags, []);

  return data;
}

function serializeReview(review: Review) {
  return {
    ...review,
    tags: parseJsonValue(review.tags, [])
  };
}

async function findOwnedReview(userId: string, reviewId: string): Promise<Review> {
  const review = await prisma.review.findFirst({
    where: { id: reviewId, userId }
  });

  if (!review) {
    throw notFound('Review');
  }

  return review;
}

async function validateRelations(userId: string, body: Record<string, unknown>): Promise<void> {
  const contentId = readOptionalString(body, 'contentId');
  const topicId = readOptionalString(body, 'topicId');
  const accountId = readOptionalString(body, 'accountId');
  const [content, topic, account] = await Promise.all([
    contentId ? prisma.content.findFirst({ where: { id: contentId, userId }, select: { id: true } }) : Promise.resolve(null),
    topicId ? prisma.topic.findFirst({ where: { id: topicId, userId }, select: { id: true } }) : Promise.resolve(null),
    accountId ? prisma.account.findFirst({ where: { id: accountId, userId }, select: { id: true } }) : Promise.resolve(null)
  ]);

  if (contentId && !content) {
    throw notFound('Content');
  }

  if (topicId && !topic) {
    throw notFound('Topic');
  }

  if (accountId && !account) {
    throw notFound('Account');
  }
}

function readQueryString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}
