import type { Account, Content, ContentAccount, Platform, Prisma, Task } from '@prisma/client';
import { Router } from 'express';
import { asyncHandler, HttpError, notFound } from '../../shared/errors.js';
import { sendModuleStatus } from '../../shared/http.js';
import { writeOperationLog } from '../../shared/operation-log.js';
import { readPagination } from '../../shared/pagination.js';
import { prisma } from '../../shared/prisma.js';
import { getRequestUserId, requireUserId } from '../../shared/request-context.js';
import {
  ensureAllowed,
  readBody,
  readOptionalDate,
  readOptionalString,
  readOptionalStringArray,
  readRequiredString
} from '../../shared/validation.js';

const CONTENT_STATUSES = [
  'todo',
  'scripting',
  'producing',
  'reviewing',
  'scheduled',
  'published',
  'tracking',
  'to_review',
  'archived'
] as const;

type ContentAccountRecord = ContentAccount & {
  account: Account & {
    platform: Platform;
  };
};

type ContentRecord = Content & {
  accounts: ContentAccountRecord[];
  tasks: Task[];
};

export function createContentsRouter(): Router {
  const router = Router();

  router.get('/status', (_request, response) => {
    sendModuleStatus(response, 'contents');
  });

  router.use(requireUserId);

  router.get(
    '/',
    asyncHandler(async (request, response) => {
      const userId = getRequestUserId(request);
      const { skip, take } = readPagination(request);
      const status = readQueryString(request.query.status);
      const type = readQueryString(request.query.type);
      const keyword = readQueryString(request.query.keyword);
      const accountId = readQueryString(request.query.accountId);
      const conditions: Prisma.ContentWhereInput[] = [{ userId }];

      if (status) {
        conditions.push({ status });
      }

      if (type) {
        conditions.push({ type });
      }

      if (keyword) {
        conditions.push({
          OR: [
            { title: { contains: keyword } },
            { script: { contains: keyword } },
            { coverNote: { contains: keyword } }
          ]
        });
      }

      if (accountId) {
        conditions.push({
          accounts: {
            some: { accountId }
          }
        });
      }

      const where: Prisma.ContentWhereInput = { AND: conditions };
      const [items, total] = await Promise.all([
        prisma.content.findMany({
          where,
          skip,
          take,
          orderBy: { updatedAt: 'desc' },
          include: contentInclude
        }),
        prisma.content.count({ where })
      ]);

      response.json({
        ok: true,
        data: {
          items: items.map(serializeContent),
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
      const accountIds = readOptionalStringArray(body, 'accountIds') ?? [];
      await validateTopic(userId, readOptionalString(body, 'topicId'));
      await validateAccounts(userId, accountIds);

      const content = await prisma.$transaction(async (transaction) => {
        const created = await transaction.content.create({
          data: buildContentCreateData(userId, body)
        });

        if (accountIds.length > 0) {
          await transaction.contentAccount.createMany({
            data: accountIds.map((accountId) => ({
              contentId: created.id,
              accountId
            }))
          });
        }

        return transaction.content.findUniqueOrThrow({
          where: { id: created.id },
          include: contentInclude
        });
      });

      await writeOperationLog(request, 'content.create', 'Content', content.id);

      response.status(201).json({
        ok: true,
        data: serializeContent(content)
      });
    })
  );

  router.get(
    '/:contentId',
    asyncHandler(async (request, response) => {
      const content = await findOwnedContent(getRequestUserId(request), request.params.contentId);

      response.json({
        ok: true,
        data: serializeContent(content)
      });
    })
  );

  router.patch(
    '/:contentId',
    asyncHandler(async (request, response) => {
      const userId = getRequestUserId(request);
      await findOwnedContent(userId, request.params.contentId);
      const body = readBody(request.body);
      const topicId = readOptionalString(body, 'topicId');
      const accountIds = readOptionalStringArray(body, 'accountIds');

      await validateTopic(userId, topicId);
      if (accountIds !== undefined) {
        await validateAccounts(userId, accountIds);
      }

      const content = await prisma.$transaction(async (transaction) => {
        await transaction.content.update({
          where: { id: request.params.contentId },
          data: buildContentUpdateData(body)
        });

        if (accountIds !== undefined) {
          await transaction.contentAccount.deleteMany({
            where: { contentId: request.params.contentId }
          });

          if (accountIds.length > 0) {
            await transaction.contentAccount.createMany({
              data: accountIds.map((accountId) => ({
                contentId: request.params.contentId,
                accountId
              }))
            });
          }
        }

        return transaction.content.findUniqueOrThrow({
          where: { id: request.params.contentId },
          include: contentInclude
        });
      });

      await writeOperationLog(request, 'content.update', 'Content', content.id);

      response.json({
        ok: true,
        data: serializeContent(content)
      });
    })
  );

  router.delete(
    '/:contentId',
    asyncHandler(async (request, response) => {
      const userId = getRequestUserId(request);
      await findOwnedContent(userId, request.params.contentId);

      const content = await prisma.$transaction(async (transaction) => {
        const publishJobCount = await transaction.publishJob.count({
          where: { userId, contentId: request.params.contentId }
        });

        if (publishJobCount > 0) {
          throw new HttpError(409, 'Content has publish jobs and cannot be hard deleted');
        }

        await transaction.contentAccount.deleteMany({ where: { contentId: request.params.contentId } });
        await transaction.task.deleteMany({ where: { contentId: request.params.contentId } });
        await transaction.materialContent.deleteMany({ where: { contentId: request.params.contentId } });
        await transaction.metric.updateMany({
          where: { userId, contentId: request.params.contentId },
          data: { contentId: null }
        });
        await transaction.review.updateMany({
          where: { userId, contentId: request.params.contentId },
          data: { contentId: null }
        });

        return transaction.content.delete({
          where: { id: request.params.contentId },
          include: contentInclude
        });
      });

      await writeOperationLog(request, 'content.delete', 'Content', content.id);

      response.json({
        ok: true,
        data: serializeContent(content)
      });
    })
  );

  return router;
}

const contentInclude = {
  accounts: {
    include: {
      account: {
        include: {
          platform: true
        }
      }
    }
  },
  tasks: {
    orderBy: {
      dueAt: 'asc'
    }
  }
} satisfies Prisma.ContentInclude;

function buildContentCreateData(userId: string, body: Record<string, unknown>): Prisma.ContentUncheckedCreateInput {
  const status = ensureAllowed(readOptionalString(body, 'status', 30) ?? 'todo', 'status', CONTENT_STATUSES);
  const plannedPublishAt = readOptionalDate(body, 'plannedPublishAt');
  const actualPublishAt = readOptionalDate(body, 'actualPublishAt');

  return {
    userId,
    topicId: readOptionalString(body, 'topicId') ?? null,
    title: readRequiredString(body, 'title', 200),
    status,
    type: readOptionalString(body, 'type', 60) ?? '',
    script: readOptionalString(body, 'script', 20000) ?? '',
    coverNote: readOptionalString(body, 'coverNote', 1000) ?? '',
    plannedPublishAt: plannedPublishAt ?? null,
    actualPublishAt: actualPublishAt ?? null,
    publishUrl: readOptionalString(body, 'publishUrl', 500) ?? ''
  };
}

function buildContentUpdateData(body: Record<string, unknown>): Prisma.ContentUncheckedUpdateInput {
  const data: Prisma.ContentUncheckedUpdateInput = {};
  const topicId = readOptionalString(body, 'topicId');
  const title = readOptionalString(body, 'title', 200);
  const status = readOptionalString(body, 'status', 30);
  const type = readOptionalString(body, 'type', 60);
  const script = readOptionalString(body, 'script', 20000);
  const coverNote = readOptionalString(body, 'coverNote', 1000);
  const plannedPublishAt = readOptionalDate(body, 'plannedPublishAt');
  const actualPublishAt = readOptionalDate(body, 'actualPublishAt');
  const publishUrl = readOptionalString(body, 'publishUrl', 500);

  if (topicId !== undefined) data.topicId = topicId || null;
  if (title !== undefined) data.title = title;
  if (status !== undefined) data.status = ensureAllowed(status, 'status', CONTENT_STATUSES);
  if (type !== undefined) data.type = type;
  if (script !== undefined) data.script = script;
  if (coverNote !== undefined) data.coverNote = coverNote;
  if (plannedPublishAt !== undefined) data.plannedPublishAt = plannedPublishAt;
  if (actualPublishAt !== undefined) data.actualPublishAt = actualPublishAt;
  if (publishUrl !== undefined) data.publishUrl = publishUrl;

  return data;
}

function serializeContent(content: ContentRecord) {
  return {
    id: content.id,
    userId: content.userId,
    topicId: content.topicId,
    title: content.title,
    status: content.status,
    type: content.type,
    script: content.script,
    coverNote: content.coverNote,
    plannedPublishAt: content.plannedPublishAt,
    actualPublishAt: content.actualPublishAt,
    publishUrl: content.publishUrl,
    accounts: content.accounts.map((item) => item.account),
    tasks: content.tasks,
    createdAt: content.createdAt,
    updatedAt: content.updatedAt
  };
}

async function findOwnedContent(userId: string, contentId: string): Promise<ContentRecord> {
  const content = await prisma.content.findFirst({
    where: { id: contentId, userId },
    include: contentInclude
  });

  if (!content) {
    throw notFound('Content');
  }

  return content;
}

async function validateTopic(userId: string, topicId: string | undefined): Promise<void> {
  if (!topicId) {
    return;
  }

  const topic = await prisma.topic.findFirst({
    where: { id: topicId, userId },
    select: { id: true }
  });

  if (!topic) {
    throw notFound('Topic');
  }
}

async function validateAccounts(userId: string, accountIds: readonly string[]): Promise<void> {
  if (accountIds.length === 0) {
    return;
  }

  const count = await prisma.account.count({
    where: {
      userId,
      id: { in: [...accountIds] }
    }
  });

  if (count !== accountIds.length) {
    throw new HttpError(400, 'Some accountIds do not belong to current user');
  }
}

function readQueryString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}
