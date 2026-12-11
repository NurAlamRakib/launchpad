import type { ErrorHandler, NotFoundHandler } from 'hono';
import { ApiError, ErrorCode } from '../lib/errors';
import type { AppEnv } from '../types';

/**
 * Global exception handler: every thrown ApiError becomes the unified error
 * envelope with the correct HTTP status. Unexpected errors are logged and
 * hidden behind a generic 500 message so internals never leak to clients.
 */
export const errorHandler: ErrorHandler<AppEnv> = (err, c) => {
  if (err instanceof ApiError) {
    return c.json(
      {
        code: err.code,
        message: err.message,
        data: null,
        ...(err.details !== undefined ? { errors: err.details } : {}),
      },
      err.status as 400,
    );
  }

  console.error('[unhandled error]', err);
  return c.json(
    {
      code: ErrorCode.INTERNAL,
      message: 'An unexpected server error occurred. Please try again later.',
      data: null,
    },
    500,
  );
};

/** Unknown API routes return JSON instead of the SPA fallback or plain text. */
export const notFoundHandler: NotFoundHandler<AppEnv> = (c) =>
  c.json(
    {
      code: ErrorCode.ENDPOINT_NOT_FOUND,
      message: `Endpoint not found: ${c.req.method} ${new URL(c.req.url).pathname}`,
      data: null,
    },
    404,
  );
