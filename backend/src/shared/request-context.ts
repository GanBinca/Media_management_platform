import type { NextFunction, Request, Response } from 'express';
import { HttpError } from './errors.js';
import { prisma } from './prisma.js';

declare global {
  namespace Express {
    interface Request {
      userId?: string;
    }
  }
}

export async function requireUserId(request: Request, _response: Response, next: NextFunction): Promise<void> {
  try {
    const headerValue = request.header('x-user-id');
    const userId = typeof headerValue === 'string' ? headerValue.trim() : '';

    if (!userId) {
      throw new HttpError(401, 'Missing x-user-id header');
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true }
    });

    if (!user) {
      throw new HttpError(401, 'Invalid x-user-id header');
    }

    request.userId = user.id;
    next();
  } catch (error) {
    next(error);
  }
}

export function getRequestUserId(request: Request): string {
  if (!request.userId) {
    throw new HttpError(401, 'Missing request user context');
  }

  return request.userId;
}
