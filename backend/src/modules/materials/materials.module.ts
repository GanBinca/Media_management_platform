import type { Material, MaterialContent, MaterialTopic, Prisma } from '@prisma/client';
import { Router } from 'express';
import { asyncHandler, HttpError, notFound } from '../../shared/errors.js';
import { sendModuleStatus } from '../../shared/http.js';
import { writeOperationLog } from '../../shared/operation-log.js';
import { readPagination } from '../../shared/pagination.js';
import { prisma } from '../../shared/prisma.js';
import { getRequestUserId, requireUserId } from '../../shared/request-context.js';
import {
  parseJsonValue,
  readBody,
  readOptionalString,
  readOptionalStringArray,
  readRequiredString,
  stringifyJson
} from '../../shared/validation.js';

type MaterialRecord = Material & {
  topics: MaterialTopic[];
  contents: MaterialContent[];
};

export function createMaterialsRouter(): Router {
  const router = Router();

  router.get('/status', (_request, response) => {
    sendModuleStatus(response, 'materials');
  });

  router.use(requireUserId);

  router.get(
    '/',
    asyncHandler(async (request, response) => {
      const userId = getRequestUserId(request);
      const { skip, take } = readPagination(request);
      const type = readQueryString(request.query.type);
      const keyword = readQueryString(request.query.keyword);
      const conditions: Prisma.MaterialWhereInput[] = [{ userId }];

      if (type) {
        conditions.push({ type });
      }

      if (keyword) {
        conditions.push({
          OR: [
            { name: { contains: keyword } },
            { sourceUrl: { contains: keyword } },
            { snapshotTitle: { contains: keyword } },
            { snapshotContent: { contains: keyword } }
          ]
        });
      }

      const where: Prisma.MaterialWhereInput = { AND: conditions };
      const [items, total] = await Promise.all([
        prisma.material.findMany({
          where,
          skip,
          take,
          orderBy: { updatedAt: 'desc' },
          include: materialInclude
        }),
        prisma.material.count({ where })
      ]);

      response.json({
        ok: true,
        data: {
          items: items.map(serializeMaterial),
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
      const topicIds = uniqueStrings(readOptionalStringArray(body, 'topicIds') ?? []);
      const contentIds = uniqueStrings(readOptionalStringArray(body, 'contentIds') ?? []);

      await validateTopics(userId, topicIds);
      await validateContents(userId, contentIds);

      const material = await prisma.$transaction(async (transaction) => {
        const created = await transaction.material.create({
          data: buildMaterialCreateData(userId, body)
        });

        if (topicIds.length > 0) {
          await transaction.materialTopic.createMany({
            data: topicIds.map((topicId) => ({
              materialId: created.id,
              topicId
            }))
          });
        }

        if (contentIds.length > 0) {
          await transaction.materialContent.createMany({
            data: contentIds.map((contentId) => ({
              materialId: created.id,
              contentId
            }))
          });
        }

        return transaction.material.findUniqueOrThrow({
          where: { id: created.id },
          include: materialInclude
        });
      });

      await writeOperationLog(request, 'material.create', 'Material', material.id);

      response.status(201).json({
        ok: true,
        data: serializeMaterial(material)
      });
    })
  );

  router.get(
    '/:materialId',
    asyncHandler(async (request, response) => {
      const material = await findOwnedMaterial(getRequestUserId(request), request.params.materialId);

      response.json({
        ok: true,
        data: serializeMaterial(material)
      });
    })
  );

  router.patch(
    '/:materialId',
    asyncHandler(async (request, response) => {
      const userId = getRequestUserId(request);
      await findOwnedMaterial(userId, request.params.materialId);
      const body = readBody(request.body);
      const topicIds = readOptionalStringArray(body, 'topicIds');
      const contentIds = readOptionalStringArray(body, 'contentIds');
      const normalizedTopicIds = topicIds ? uniqueStrings(topicIds) : undefined;
      const normalizedContentIds = contentIds ? uniqueStrings(contentIds) : undefined;

      if (normalizedTopicIds) {
        await validateTopics(userId, normalizedTopicIds);
      }

      if (normalizedContentIds) {
        await validateContents(userId, normalizedContentIds);
      }

      const material = await prisma.$transaction(async (transaction) => {
        await transaction.material.update({
          where: { id: request.params.materialId },
          data: buildMaterialUpdateData(body)
        });

        if (normalizedTopicIds !== undefined) {
          await transaction.materialTopic.deleteMany({ where: { materialId: request.params.materialId } });

          if (normalizedTopicIds.length > 0) {
            await transaction.materialTopic.createMany({
              data: normalizedTopicIds.map((topicId) => ({
                materialId: request.params.materialId,
                topicId
              }))
            });
          }
        }

        if (normalizedContentIds !== undefined) {
          await transaction.materialContent.deleteMany({ where: { materialId: request.params.materialId } });

          if (normalizedContentIds.length > 0) {
            await transaction.materialContent.createMany({
              data: normalizedContentIds.map((contentId) => ({
                materialId: request.params.materialId,
                contentId
              }))
            });
          }
        }

        return transaction.material.findUniqueOrThrow({
          where: { id: request.params.materialId },
          include: materialInclude
        });
      });

      await writeOperationLog(request, 'material.update', 'Material', material.id);

      response.json({
        ok: true,
        data: serializeMaterial(material)
      });
    })
  );

  router.delete(
    '/:materialId',
    asyncHandler(async (request, response) => {
      const userId = getRequestUserId(request);
      await findOwnedMaterial(userId, request.params.materialId);
      const material = await prisma.$transaction(async (transaction) => {
        await transaction.materialTopic.deleteMany({ where: { materialId: request.params.materialId } });
        await transaction.materialContent.deleteMany({ where: { materialId: request.params.materialId } });

        return transaction.material.delete({
          where: { id: request.params.materialId },
          include: materialInclude
        });
      });

      await writeOperationLog(request, 'material.delete', 'Material', material.id);

      response.json({
        ok: true,
        data: serializeMaterial(material)
      });
    })
  );

  return router;
}

const materialInclude = {
  topics: true,
  contents: true
} satisfies Prisma.MaterialInclude;

function buildMaterialCreateData(userId: string, body: Record<string, unknown>): Prisma.MaterialUncheckedCreateInput {
  return {
    userId,
    name: readRequiredString(body, 'name', 200),
    type: readRequiredString(body, 'type', 60),
    tags: stringifyJson(readOptionalStringArray(body, 'tags') ?? [], []),
    sourceUrl: readOptionalString(body, 'sourceUrl', 500) ?? '',
    snapshotTitle: readOptionalString(body, 'snapshotTitle', 300) ?? '',
    snapshotContent: readOptionalString(body, 'snapshotContent', 20000) ?? '',
    snapshotImageUrl: readOptionalString(body, 'snapshotImageUrl', 500) ?? ''
  };
}

function buildMaterialUpdateData(body: Record<string, unknown>): Prisma.MaterialUncheckedUpdateInput {
  const data: Prisma.MaterialUncheckedUpdateInput = {};
  const name = readOptionalString(body, 'name', 200);
  const type = readOptionalString(body, 'type', 60);
  const tags = readOptionalStringArray(body, 'tags');
  const sourceUrl = readOptionalString(body, 'sourceUrl', 500);
  const snapshotTitle = readOptionalString(body, 'snapshotTitle', 300);
  const snapshotContent = readOptionalString(body, 'snapshotContent', 20000);
  const snapshotImageUrl = readOptionalString(body, 'snapshotImageUrl', 500);

  if (name !== undefined) data.name = name;
  if (type !== undefined) data.type = type;
  if (tags !== undefined) data.tags = stringifyJson(tags, []);
  if (sourceUrl !== undefined) data.sourceUrl = sourceUrl;
  if (snapshotTitle !== undefined) data.snapshotTitle = snapshotTitle;
  if (snapshotContent !== undefined) data.snapshotContent = snapshotContent;
  if (snapshotImageUrl !== undefined) data.snapshotImageUrl = snapshotImageUrl;

  return data;
}

function serializeMaterial(material: MaterialRecord) {
  return {
    id: material.id,
    userId: material.userId,
    name: material.name,
    type: material.type,
    tags: parseJsonValue(material.tags, []),
    sourceUrl: material.sourceUrl,
    snapshotTitle: material.snapshotTitle,
    snapshotContent: material.snapshotContent,
    snapshotImageUrl: material.snapshotImageUrl,
    topicIds: material.topics.map((item) => item.topicId),
    contentIds: material.contents.map((item) => item.contentId),
    createdAt: material.createdAt,
    updatedAt: material.updatedAt
  };
}

async function findOwnedMaterial(userId: string, materialId: string): Promise<MaterialRecord> {
  const material = await prisma.material.findFirst({
    where: { id: materialId, userId },
    include: materialInclude
  });

  if (!material) {
    throw notFound('Material');
  }

  return material;
}

async function validateTopics(userId: string, topicIds: readonly string[]): Promise<void> {
  if (topicIds.length === 0) {
    return;
  }

  const count = await prisma.topic.count({
    where: {
      userId,
      id: { in: [...topicIds] }
    }
  });

  if (count !== topicIds.length) {
    throw new HttpError(400, 'Some topicIds do not belong to current user');
  }
}

async function validateContents(userId: string, contentIds: readonly string[]): Promise<void> {
  if (contentIds.length === 0) {
    return;
  }

  const count = await prisma.content.count({
    where: {
      userId,
      id: { in: [...contentIds] }
    }
  });

  if (count !== contentIds.length) {
    throw new HttpError(400, 'Some contentIds do not belong to current user');
  }
}

function uniqueStrings(values: readonly string[]): string[] {
  return [...new Set(values)];
}

function readQueryString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}
