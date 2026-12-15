import { handle } from 'hono/cloudflare-pages';
import { app } from '../../backend/src/app';

/**
 * Cloudflare Pages Functions catch-all entry point.
 * Every request under /api/* is served by the Hono application.
 */
export const onRequest = handle(app);
