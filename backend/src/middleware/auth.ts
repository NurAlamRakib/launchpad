import { createMiddleware } from 'hono/factory';
import type { AppEnv, AuthUser, Env, Role, UserRow } from '../types';
import { ApiError, ErrorCode, forbidden } from '../lib/errors';
import { extractBearerToken, verifyAuthToken } from '../lib/jwt';

/** Read the JWT signing secret from the environment, failing loudly if missing. */
export function getJwtSecret(env: Env): string {
  const secret = env.JWT_SECRET;
  if (!secret || secret.length < 16) {
    throw new ApiError(500, ErrorCode.INTERNAL, 'Authentication service is not configured.');
  }
  return secret;
}

type AuthRow = Pick<UserRow, 'id' | 'name' | 'email' | 'role' | 'status' | 'token_version'>;

/**
 * Validate a bearer token and resolve the current user from D1.
 * - 401: malformed/expired token, unknown account, or revoked token version
 * - 403: account suspended
 */
async function resolveUser(env: Env, token: string): Promise<AuthUser> {
  const payload = await verifyAuthToken(token, getJwtSecret(env));
  const userId = Number(payload.sub);
  if (!Number.isInteger(userId) || userId < 1) {
    throw new ApiError(401, ErrorCode.UNAUTHORIZED, 'Invalid or expired token. Please log in again.');
  }
  const row = await env.DB.prepare(
    'SELECT id, name, email, role, status, token_version FROM users WHERE id = ?',
  )
    .bind(userId)
    .first<AuthRow>();

  if (!row) throw new ApiError(401, ErrorCode.UNAUTHORIZED, 'This account no longer exists.');
  if (row.status === 'suspended') {
    throw new ApiError(403, ErrorCode.ACCOUNT_SUSPENDED, 'Your account has been suspended. Please contact an administrator.');
  }
  if (row.token_version !== payload.ver) {
    throw new ApiError(401, ErrorCode.UNAUTHORIZED, 'Your session has been revoked. Please log in again.');
  }
  return { id: row.id, email: row.email, name: row.name, role: row.role, tokenVersion: row.token_version };
}

/** Reject the request with 401 unless a valid bearer token is supplied. */
export const requireAuth = createMiddleware<AppEnv>(async (c, next) => {
  const token = extractBearerToken(c.req.header('Authorization'));
  if (!token) throw new ApiError(401, ErrorCode.UNAUTHORIZED, 'Authentication required. Please log in.');
  c.set('user', await resolveUser(c.env, token));
  await next();
});

/**
 * Attach the user when a valid token is present, otherwise continue as a guest.
 * Used by public endpoints that personalise their response (e.g. project detail).
 */
export const optionalAuth = createMiddleware<AppEnv>(async (c, next) => {
  const token = extractBearerToken(c.req.header('Authorization'));
  if (token) {
    try {
      c.set('user', await resolveUser(c.env, token));
    } catch {
      // Public endpoints treat invalid / revoked credentials as anonymous access.
    }
  }
  await next();
});

/** Role-based access control: allow only the listed roles (must run after requireAuth). */
export function requireRole(...roles: Role[]) {
  return createMiddleware<AppEnv>(async (c, next) => {
    const user = c.get('user');
    if (!user) throw new ApiError(401, ErrorCode.UNAUTHORIZED, 'Authentication required. Please log in.');
    if (!roles.includes(user.role)) throw forbidden('Administrator access is required for this action.');
    await next();
  });
}

export const requireAdmin = requireRole('admin');

/** Convenience accessor for routes mounted behind requireAuth. */
export function currentUser(c: { get: (key: 'user') => AuthUser | undefined }): AuthUser {
  const user = c.get('user');
  if (!user) throw new ApiError(401, ErrorCode.UNAUTHORIZED, 'Authentication required. Please log in.');
  return user;
}
