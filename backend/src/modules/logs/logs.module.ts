import { Router } from 'express';
import { asyncHandler } from '../../shared/errors.js';
import { sendModuleStatus } from '../../shared/http.js';
import { readPagination } from '../../shared/pagination.js';
import { prisma } from '../../shared/prisma.js';
import { getRequestUserId, requireUserId } from '../../shared/request-context.js';
import { parseJsonValue } from '../../shared/validation.js';

export function createLogsRouter(): Router {
  const router = Router();

  router.get('/status', (_request, response) => {
    sendModuleStatus(response, 'logs');
  });

  router.use(requireUserId);

  router.get(
    '/',
    asyncHandler(async (request, response) => {
      const userId = getRequestUserId(request);
      const { skip, take } = readPagination(request);
      const [items, total] = await Promise.all([
        prisma.operationLog.findMany({
          where: { userId },
          skip,
          take,
          orderBy: { createdAt: 'desc' }
        }),
        prisma.operationLog.count({ where: { userId } })
      ]);

      response.json({
        ok: true,
        data: {
          items: items.map((item) => ({
            ...item,
            metadata: parseJsonValue(item.metadata, {})
          })),
          total
        }
      });
    })
  );

  return router;
}
