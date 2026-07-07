import { Router } from 'express';
import { sendModuleStatus, sendNotImplemented } from '../../shared/http.js';

export function createAnalyticsRouter(): Router {
  const router = Router();

  router.get('/status', (_request, response) => {
    sendModuleStatus(response, 'analytics');
  });

  router.get('/overview', (_request, response) => {
    sendNotImplemented(response, 'analytics', 'overview');
  });

  router.get('/trends', (_request, response) => {
    sendNotImplemented(response, 'analytics', 'trends');
  });

  router.get('/rankings', (_request, response) => {
    sendNotImplemented(response, 'analytics', 'rankings');
  });

  return router;
}
