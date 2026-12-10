import type { Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';

/**
 * Unified response envelope used by every endpoint.
 *
 * Success: { code: 0, message: "OK", data: <payload>, meta?: <pagination> }
 * Failure: { code: 4xxxx, message: "<reason>", data: null }  (see errors.ts)
 */
export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export function success(
  c: Context,
  data: unknown,
  message = 'OK',
  status: ContentfulStatusCode = 200,
  meta?: Record<string, unknown>,
) {
  return c.json(
    {
      code: 0,
      message,
      data,
      ...(meta ? { meta } : {}),
    },
    status,
  );
}

export function created(c: Context, data: unknown, message = 'Created') {
  return success(c, data, message, 201);
}

/** 204 No Content — used by DELETE endpoints and unbookmarking. */
export function noContent(c: Context) {
  return c.body(null, 204);
}
