import type { Request } from 'express';

export interface Pagination {
  readonly skip: number;
  readonly take: number;
}

const DEFAULT_TAKE = 50;
const MAX_TAKE = 200;

export function readPagination(request: Request): Pagination {
  const page = readPositiveQueryInt(request.query.page, 1);
  const pageSize = Math.min(readPositiveQueryInt(request.query.pageSize, DEFAULT_TAKE), MAX_TAKE);

  return {
    skip: (page - 1) * pageSize,
    take: pageSize
  };
}

function readPositiveQueryInt(value: unknown, fallback: number): number {
  if (typeof value !== 'string') {
    return fallback;
  }

  const parsed = Number.parseInt(value, 10);

  if (!Number.isInteger(parsed) || parsed <= 0) {
    return fallback;
  }

  return parsed;
}
