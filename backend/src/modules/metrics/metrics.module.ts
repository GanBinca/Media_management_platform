import type { Metric, Prisma } from '@prisma/client';
import { Router } from 'express';
import { asyncHandler, HttpError, notFound } from '../../shared/errors.js';
import { sendModuleStatus } from '../../shared/http.js';
import { writeOperationLog } from '../../shared/operation-log.js';
import { readPagination } from '../../shared/pagination.js';
import { prisma } from '../../shared/prisma.js';
import { getRequestUserId, requireUserId } from '../../shared/request-context.js';
import {
  readBody,
  readOptionalDate,
  readOptionalNonNegativeInteger,
  readOptionalString,
  readRequiredNonNegativeInteger,
  readRequiredString
} from '../../shared/validation.js';

export function createMetricsRouter(): Router {
  const router = Router();

  router.get('/status', (_request, response) => {
    sendModuleStatus(response, 'metrics');
  });

  router.use(requireUserId);

  router.get(
    '/',
    asyncHandler(async (request, response) => {
      const userId = getRequestUserId(request);
      const { skip, take } = readPagination(request);
      const platformId = readQueryString(request.query.platformId);
      const accountId = readQueryString(request.query.accountId);
      const contentId = readQueryString(request.query.contentId);
      const dateFrom = readQueryDate(request.query.dateFrom);
      const dateTo = readQueryDate(request.query.dateTo);
      const conditions: Prisma.MetricWhereInput[] = [{ userId }];

      if (platformId) conditions.push({ platformId });
      if (accountId) conditions.push({ accountId });
      if (contentId) conditions.push({ contentId });

      if (dateFrom || dateTo) {
        conditions.push({
          recordedAt: {
            gte: dateFrom,
            lte: dateTo
          }
        });
      }

      const where: Prisma.MetricWhereInput = { AND: conditions };
      const [items, total] = await Promise.all([
        prisma.metric.findMany({
          where,
          skip,
          take,
          orderBy: { recordedAt: 'desc' }
        }),
        prisma.metric.count({ where })
      ]);

      response.json({
        ok: true,
        data: {
          items,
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
      const platformId = readRequiredString(body, 'platformId');
      const accountId = readRequiredString(body, 'accountId');
      const contentId = readOptionalString(body, 'contentId');

      await validateMetricRelations(userId, platformId, accountId, contentId);

      const metric = await prisma.metric.create({
        data: buildMetricCreateData(userId, body)
      });

      await writeOperationLog(request, 'metric.create', 'Metric', metric.id);

      response.status(201).json({
        ok: true,
        data: metric
      });
    })
  );

  router.get(
    '/:metricId',
    asyncHandler(async (request, response) => {
      const metric = await findOwnedMetric(getRequestUserId(request), request.params.metricId);

      response.json({
        ok: true,
        data: metric
      });
    })
  );

  router.patch(
    '/:metricId',
    asyncHandler(async (request, response) => {
      const userId = getRequestUserId(request);
      const existing = await findOwnedMetric(userId, request.params.metricId);
      const body = readBody(request.body);
      const platformId = readOptionalString(body, 'platformId') ?? existing.platformId;
      const accountId = readOptionalString(body, 'accountId') ?? existing.accountId;
      const contentId = readOptionalString(body, 'contentId') ?? existing.contentId ?? undefined;

      await validateMetricRelations(userId, platformId, accountId, contentId);

      const metric = await prisma.metric.update({
        where: { id: request.params.metricId },
        data: buildMetricUpdateData(body)
      });

      await writeOperationLog(request, 'metric.update', 'Metric', metric.id);

      response.json({
        ok: true,
        data: metric
      });
    })
  );

  router.delete(
    '/:metricId',
    asyncHandler(async (request, response) => {
      const userId = getRequestUserId(request);
      await findOwnedMetric(userId, request.params.metricId);
      const metric = await prisma.metric.delete({
        where: { id: request.params.metricId }
      });

      await writeOperationLog(request, 'metric.delete', 'Metric', metric.id);

      response.json({
        ok: true,
        data: metric
      });
    })
  );

  return router;
}

function buildMetricCreateData(userId: string, body: Record<string, unknown>): Prisma.MetricUncheckedCreateInput {
  const recordedAt = readOptionalDate(body, 'recordedAt');

  return {
    userId,
    platformId: readRequiredString(body, 'platformId'),
    accountId: readRequiredString(body, 'accountId'),
    contentId: readOptionalString(body, 'contentId') ?? null,
    views: readRequiredNonNegativeInteger(body, 'views'),
    likes: readOptionalNonNegativeInteger(body, 'likes') ?? 0,
    comments: readOptionalNonNegativeInteger(body, 'comments') ?? 0,
    favorites: readOptionalNonNegativeInteger(body, 'favorites') ?? 0,
    shares: readOptionalNonNegativeInteger(body, 'shares') ?? 0,
    followersGained: readOptionalNonNegativeInteger(body, 'followersGained') ?? 0,
    conversions: readOptionalNonNegativeInteger(body, 'conversions') ?? 0,
    recordedAt: recordedAt ?? new Date()
  };
}

function buildMetricUpdateData(body: Record<string, unknown>): Prisma.MetricUncheckedUpdateInput {
  const data: Prisma.MetricUncheckedUpdateInput = {};
  const platformId = readOptionalString(body, 'platformId');
  const accountId = readOptionalString(body, 'accountId');
  const contentId = readOptionalString(body, 'contentId');
  const recordedAt = readOptionalDate(body, 'recordedAt');

  if (platformId !== undefined) data.platformId = platformId;
  if (accountId !== undefined) data.accountId = accountId;
  if (contentId !== undefined) data.contentId = contentId || null;
  if (recordedAt instanceof Date) data.recordedAt = recordedAt;

  assignMetricNumber(data, body, 'views');
  assignMetricNumber(data, body, 'likes');
  assignMetricNumber(data, body, 'comments');
  assignMetricNumber(data, body, 'favorites');
  assignMetricNumber(data, body, 'shares');
  assignMetricNumber(data, body, 'followersGained');
  assignMetricNumber(data, body, 'conversions');

  return data;
}

function assignMetricNumber(data: Prisma.MetricUncheckedUpdateInput, body: Record<string, unknown>, field: string): void {
  const value = readOptionalNonNegativeInteger(body, field);

  if (value !== undefined) {
    data[field as keyof Prisma.MetricUncheckedUpdateInput] = value;
  }
}

async function findOwnedMetric(userId: string, metricId: string): Promise<Metric> {
  const metric = await prisma.metric.findFirst({
    where: { id: metricId, userId }
  });

  if (!metric) {
    throw notFound('Metric');
  }

  return metric;
}

async function validateMetricRelations(
  userId: string,
  platformId: string,
  accountId: string,
  contentId: string | undefined
): Promise<void> {
  const [platform, account, content] = await Promise.all([
    prisma.platform.findUnique({ where: { id: platformId }, select: { id: true } }),
    prisma.account.findFirst({ where: { id: accountId, userId }, select: { id: true, platformId: true } }),
    contentId
      ? prisma.content.findFirst({ where: { id: contentId, userId }, select: { id: true } })
      : Promise.resolve(null)
  ]);

  if (!platform) {
    throw notFound('Platform');
  }

  if (!account) {
    throw notFound('Account');
  }

  if (account.platformId !== platformId) {
    throw new HttpError(400, 'Metric platformId must match account platformId');
  }

  if (contentId && !content) {
    throw notFound('Content');
  }
}

function readQueryString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}

function readQueryDate(value: unknown): Date | undefined {
  if (typeof value !== 'string' || value.trim().length === 0) {
    return undefined;
  }

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}
