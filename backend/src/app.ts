import express, { type Express } from 'express';
import type { BackendEnv } from './config/env.js';
import { createCorsMiddleware } from './shared/cors.js';
import { errorHandler } from './shared/errors.js';
import { createAccountsRouter } from './modules/accounts/accounts.module.js';
import { createAiRouter } from './modules/ai/ai.module.js';
import { createAnalyticsRouter } from './modules/analytics/analytics.module.js';
import { createAuthRouter } from './modules/auth/auth.module.js';
import { createContentsRouter } from './modules/contents/contents.module.js';
import { createLogsRouter } from './modules/logs/logs.module.js';
import { createMaterialsRouter } from './modules/materials/materials.module.js';
import { createMetricsRouter } from './modules/metrics/metrics.module.js';
import { createOAuthRouter } from './modules/oauth/oauth.module.js';
import { createPlatformsRouter } from './modules/platforms/platforms.module.js';
import { createPublishRouter } from './modules/publish/publish.module.js';
import { startPublishJobWorker } from './modules/publish/publish-worker.js';
import { createReviewsRouter } from './modules/reviews/reviews.module.js';
import { createSyncRouter } from './modules/sync/sync.module.js';
import { createTopicsRouter } from './modules/topics/topics.module.js';

export function createApp(env: BackendEnv): Express {
  const app = express();

  app.disable('x-powered-by');
  app.use(createCorsMiddleware(env));
  app.use(express.json({ limit: '1mb' }));

  app.get('/health', (_request, response) => {
    response.status(200).json({
      status: 'ok',
      service: 'media-ops-backend',
      environment: env.nodeEnv,
      timestamp: new Date().toISOString(),
      uptime: process.uptime()
    });
  });

  app.use('/api/auth', createAuthRouter());
  app.use('/api/ai', createAiRouter(env));
  const accountsRouter = createAccountsRouter(env);
  app.use('/api/accounts', accountsRouter);
  app.use('/accounts', accountsRouter);
  app.use('/api/platforms', createPlatformsRouter());
  app.use('/api/topics', createTopicsRouter());
  app.use('/api/contents', createContentsRouter());
  app.use('/api/materials', createMaterialsRouter());
  app.use('/api/metrics', createMetricsRouter());
  app.use('/api/reviews', createReviewsRouter());
  const oauthRouter = createOAuthRouter(env);
  app.use('/api/oauth', oauthRouter);
  app.use('/oauth', oauthRouter);
  app.use('/api/publish', createPublishRouter(env));
  startPublishJobWorker(env);
  app.use('/api/sync', createSyncRouter());
  app.use('/api/analytics', createAnalyticsRouter());
  app.use('/api/logs', createLogsRouter());

  app.use((_request, response) => {
    response.status(404).json({
      ok: false,
      message: 'Route not found'
    });
  });

  app.use(errorHandler);

  return app;
}
