import { Hono } from 'hono';
import { cors } from 'hono/cors';
import type { AppEnv } from './types';
import { errorHandler, notFoundHandler } from './middleware/error';
import { securityHeaders } from './middleware/security';
import { success } from './lib/response';
import { authRoutes } from './routes/auth';
import { userRoutes } from './routes/users';
import { projectRoutes } from './routes/projects';
import { requestRoutes } from './routes/requests';
import { milestoneRoutes } from './routes/milestones';
import { feedbackRoutes } from './routes/feedback';
import { catalogRoutes } from './routes/catalog';
import { adminRoutes } from './routes/admin';

/**
 * Build the LaunchPad REST API (mounted at /api).
 *
 * Layer map:
 *   routes/*      -> HTTP controllers (validation, status codes)
 *   services/*    -> reusable data access & business logic
 *   middleware/*  -> authentication, RBAC, error handling, security headers
 *   db (D1)       -> SQLite-compatible relational database
 */
export function createApp() {
  const app = new Hono<AppEnv>().basePath('/api');

  app.onError(errorHandler);
  app.notFound(notFoundHandler);

  app.use('*', securityHeaders);
  app.use(
    '*',
    cors({
      origin: '*',
      allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowHeaders: ['Content-Type', 'Authorization'],
      maxAge: 86400,
    }),
  );

  app.get('/health', (c) =>
    success(c, {
      status: 'ok',
      service: 'launchpad-api',
      time: new Date().toISOString(),
    }),
  );

  app.route('/auth', authRoutes);
  app.route('/users', userRoutes);
  app.route('/admin', adminRoutes);

  // Feature routes share the /api root: /projects/:id/requests, /milestones/:id, /categories, ...
  app.route('/', requestRoutes);
  app.route('/', milestoneRoutes);
  app.route('/', feedbackRoutes);
  app.route('/', catalogRoutes);
  app.route('/projects', projectRoutes);

  return app;
}

export const app = createApp();
