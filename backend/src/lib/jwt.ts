import { sign, verify } from 'hono/jwt';
import type { Role } from '../types';
import { ApiError, ErrorCode } from './errors';

/**
 * Stateless authentication with HS256 JSON Web Tokens.
 *
 * Payload: sub (user id), email, role, name, ver (users.token_version), iat, exp.
 * `ver` lets the server revoke every token issued to a user by incrementing
 * users.token_version (logout, password change, suspension, role change).
 * Never put secrets or passwords inside the payload - JWTs are only signed.
 */

export const JWT_ALG = 'HS256';
export const TOKEN_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

export interface TokenSubject {
  id: number;
  email: string;
  name: string;
  role: Role;
  token_version: number;
}

export interface AuthTokenPayload {
  sub: string;
  email: string;
  role: Role;
  name: string;
  ver: number;
  iat: number;
  exp: number;
  [key: string]: unknown;
}

export async function signAuthToken(
  user: TokenSubject,
  secret: string,
  ttlSeconds: number = TOKEN_TTL_SECONDS,
  nowMs: number = Date.now(),
): Promise<string> {
  const now = Math.floor(nowMs / 1000);
  const payload: Record<string, unknown> = {
    sub: String(user.id),
    email: user.email,
    role: user.role,
    name: user.name,
    ver: user.token_version,
    iat: now,
    exp: now + ttlSeconds,
  };
  return sign(payload, secret, JWT_ALG);
}

export async function verifyAuthToken(token: string, secret: string): Promise<AuthTokenPayload> {
  if (!token || token.split('.').length !== 3) {
    throw new ApiError(401, ErrorCode.UNAUTHORIZED, 'Invalid or expired token. Please log in again.');
  }
  try {
    const payload = await verify(token, secret, JWT_ALG);
    const valid =
      typeof payload.sub === 'string' &&
      typeof payload.email === 'string' &&
      typeof payload.name === 'string' &&
      (payload.role === 'student' || payload.role === 'admin') &&
      typeof payload.ver === 'number' &&
      typeof payload.exp === 'number';
    if (!valid) throw new Error('Malformed payload');
    return payload as AuthTokenPayload;
  } catch {
    throw new ApiError(401, ErrorCode.UNAUTHORIZED, 'Invalid or expired token. Please log in again.');
  }
}

/** Extract the token from an `Authorization: Bearer <token>` header. */
export function extractBearerToken(header: string | undefined | null): string | null {
  if (!header) return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? (match[1] as string).trim() : null;
}
