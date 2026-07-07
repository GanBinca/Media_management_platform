import { Router } from 'express';
import { asyncHandler } from '../../shared/errors.js';
import { sendModuleStatus, sendNotImplemented } from '../../shared/http.js';
import { prisma } from '../../shared/prisma.js';

export function createPlatformsRouter(): Router {
  const router = Router();

  router.get('/status', (_request, response) => {
    sendModuleStatus(response, 'platforms');
  });

  router.get(
    '/',
    asyncHandler(async (_request, response) => {
      const platforms = await prisma.platform.findMany({
        orderBy: { name: 'asc' }
      });

      response.json({
        ok: true,
        data: platforms
      });
    })
  );

  router.get('/integrations', (_request, response) => {
    sendNotImplemented(response, 'platforms', 'listIntegrations');
  });

  router.post('/integrations', (_request, response) => {
    sendNotImplemented(response, 'platforms', 'createIntegration');
  });

  return router;
}
