import { createMiddleware } from 'hono/factory';
import type { AppEnv } from '../types';

/**
 * Baseline hardening headers for API responses.
 * The static frontend receives its own headers from Cloudflare Pages (`public/_headers`).
 */
export const securityHeaders = createMiddleware<AppEnv>(async (c, next) => {
  await next();
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('X-Frame-Options', 'DENY');
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  c.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  c.header('Cache-Control', 'no-store');
});
