import { Prisma } from '@prisma/client';
import type { NextFunction, Request, Response } from 'express';

export interface FieldIssue {
  readonly field: string;
  readonly message: string;
}

export class HttpError extends Error {
  readonly statusCode: number;
  readonly issues: readonly FieldIssue[];

  constructor(statusCode: number, message: string, issues: readonly FieldIssue[] = []) {
    super(message);
    this.name = 'HttpError';
    this.statusCode = statusCode;
    this.issues = issues;
  }
}

export class ValidationError extends HttpError {
  constructor(message: string, issues: readonly FieldIssue[]) {
    super(400, message, issues);
    this.name = 'ValidationError';
  }
}

export function notFound(resourceName: string): HttpError {
  return new HttpError(404, `${resourceName} not found`);
}

export function asyncHandler(
  handler: (request: Request, response: Response, next: NextFunction) => Promise<void>
) {
  return (request: Request, response: Response, next: NextFunction): void => {
    handler(request, response, next).catch(next);
  };
}

export function errorHandler(
  error: unknown,
  request: Request,
  response: Response,
  _next: NextFunction
): void {
  const normalizedError = normalizeError(error);

  if (normalizedError.statusCode >= 500) {
    console.error('Unhandled backend error', {
      path: request.path,
      method: request.method,
      message: normalizedError.message
    });
  }

  response.status(normalizedError.statusCode).json({
    ok: false,
    message: normalizedError.message,
    issues: normalizedError.issues
  });
}

function normalizeError(error: unknown): HttpError {
  if (error instanceof HttpError) {
    return error;
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2025') {
      return new HttpError(404, 'Record not found');
    }

    if (error.code === 'P2002') {
      return new HttpError(409, 'Unique constraint failed');
    }

    if (error.code === 'P2003') {
      return new HttpError(400, 'Foreign key constraint failed');
    }
  }

  if (error instanceof Error) {
    return new HttpError(500, error.message);
  }

  return new HttpError(500, 'Unknown backend error');
}
