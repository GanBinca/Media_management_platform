import { ValidationError, type FieldIssue } from './errors.js';

export type RequestInput = Record<string, unknown>;

export function readBody(value: unknown): RequestInput {
  if (isRecord(value)) {
    return value;
  }

  throw new ValidationError('Invalid request body', [
    { field: 'body', message: 'Body must be a JSON object' }
  ]);
}

export function readRequiredString(input: RequestInput, field: string, maxLength = 200): string {
  const value = input[field];

  if (typeof value !== 'string' || value.trim().length === 0) {
    throw fieldError(field, 'Required non-empty string');
  }

  return trimLength(value, field, maxLength);
}

export function readOptionalString(input: RequestInput, field: string, maxLength = 1000): string | undefined {
  const value = input[field];

  if (value === undefined || value === null) {
    return undefined;
  }

  if (typeof value !== 'string') {
    throw fieldError(field, 'Must be a string');
  }

  return trimLength(value, field, maxLength);
}

export function readOptionalStringArray(input: RequestInput, field: string, maxLength = 60): string[] | undefined {
  const value = input[field];

  if (value === undefined || value === null) {
    return undefined;
  }

  if (!Array.isArray(value)) {
    throw fieldError(field, 'Must be a string array');
  }

  return value.map((item, index) => {
    if (typeof item !== 'string') {
      throw fieldError(`${field}.${index}`, 'Must be a string');
    }

    return trimLength(item, `${field}.${index}`, maxLength);
  });
}

export function readOptionalNonNegativeInteger(input: RequestInput, field: string): number | undefined {
  const value = input[field];

  if (value === undefined || value === null) {
    return undefined;
  }

  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    throw fieldError(field, 'Must be a non-negative integer');
  }

  return value;
}

export function readRequiredNonNegativeInteger(input: RequestInput, field: string): number {
  const value = readOptionalNonNegativeInteger(input, field);

  if (value === undefined) {
    throw fieldError(field, 'Required non-negative integer');
  }

  return value;
}

export function readOptionalDate(input: RequestInput, field: string): Date | null | undefined {
  const value = input[field];

  if (value === undefined) {
    return undefined;
  }

  if (value === null || value === '') {
    return null;
  }

  if (typeof value !== 'string') {
    throw fieldError(field, 'Must be an ISO date string');
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    throw fieldError(field, 'Must be a valid ISO date string');
  }

  return date;
}

export function readOptionalRecord(input: RequestInput, field: string): RequestInput | undefined {
  const value = input[field];

  if (value === undefined || value === null) {
    return undefined;
  }

  if (!isRecord(value)) {
    throw fieldError(field, 'Must be an object');
  }

  return value;
}

export function ensureAllowed(value: string, field: string, allowed: readonly string[]): string {
  if (!allowed.includes(value)) {
    throw fieldError(field, `Must be one of: ${allowed.join(', ')}`);
  }

  return value;
}

export function stringifyJson(value: unknown, fallback: unknown): string {
  return JSON.stringify(value ?? fallback);
}

export function parseJsonValue(value: string, fallback: unknown): unknown {
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

export function isRecord(value: unknown): value is RequestInput {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function trimLength(value: string, field: string, maxLength: number): string {
  const trimmed = value.trim();

  if (trimmed.length > maxLength) {
    throw fieldError(field, `Must be at most ${maxLength} characters`);
  }

  return trimmed;
}

function fieldError(field: string, message: string): ValidationError {
  return new ValidationError('Invalid input', [{ field, message } satisfies FieldIssue]);
}
