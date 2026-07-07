import type { NextFunction, Request, Response } from 'express';
import type { BackendEnv } from '../config/env.js';

export function createCorsMiddleware(env: BackendEnv) {
  return (request: Request, response: Response, next: NextFunction): void => {
    const origin = request.header('origin');
    const allowedOrigin = env.frontendUrl || origin || '*';

    if (!origin || allowedOrigin === origin || env.nodeEnv !== 'production') {
      response.header('Access-Control-Allow-Origin', origin ?? allowedOrigin);
      response.header('Vary', 'Origin');
    }

    response.header('Access-Control-Allow-Headers', 'Content-Type, Accept, x-user-id');
    response.header('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');

    if (request.method === 'OPTIONS') {
      response.sendStatus(204);
      return;
    }

    next();
  };
}
