import { Hono } from 'hono';
import type { AppEnv, UserRow } from '../types';
import { toPublicUser } from '../types';
import { ApiError, ErrorCode, conflict } from '../lib/errors';
import { hashPassword, needsRehash, verifyPassword } from '../lib/password';
import { optionalText, readJsonObject, requireEmail, requireString, validatePassword } from '../lib/validate';
import { signAuthToken } from '../lib/jwt';
import { currentUser, getJwtSecret, requireAuth } from '../middleware/auth';
import { created, success } from '../lib/response';
import { logActivity } from '../services/activity';

/** /api/auth — registration, login, logout and session introspection. */
export const authRoutes = new Hono<AppEnv>();

authRoutes.post('/register', async (c) => {
  const body = await readJsonObject(c.req);
  const name = requireString(body.name, 'Full name', { min: 2, max: 60 });
  const email = requireEmail(body.email);
  const password = validatePassword(body.password);
  const major = optionalText(body.major, 'Major', { max: 80 }) ?? '';

  const existing = await c.env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
  if (existing) throw conflict('An account with this email already exists.', ErrorCode.DUPLICATE);

  const passwordHash = await hashPassword(password);
  let userId: number;
  try {
    const result = await c.env.DB.prepare(
      'INSERT INTO users (name, email, password_hash, major, role, status) VALUES (?, ?, ?, ?, ?, ?)',
    )
      .bind(name, email, passwordHash, major, 'student', 'active')
      .run();
    userId = Number(result.meta.last_row_id);
  } catch (error) {
    if (String((error as Error).message).includes('UNIQUE')) {
      throw conflict('An account with this email already exists.', ErrorCode.DUPLICATE);
    }
    throw error;
  }

  const row = await c.env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(userId).first<UserRow>();
  if (!row) throw new ApiError(500, ErrorCode.INTERNAL, 'Account could not be loaded after registration.');

  const token = await signAuthToken(row, getJwtSecret(c.env));
  await logActivity(c.env.DB, row.id, 'user.registered', 'user', row.id, `${row.name} joined LaunchPad`);
  return created(c, { token, user: toPublicUser(row) }, 'Account created successfully.');
});

authRoutes.post('/login', async (c) => {
  const body = await readJsonObject(c.req);
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  if (!email || !password) throw new ApiError(400, ErrorCode.VALIDATION, 'Email and password are required.');

  const row = await c.env.DB.prepare('SELECT * FROM users WHERE email = ?').bind(email).first<UserRow>();
  if (!row) throw new ApiError(401, ErrorCode.INVALID_CREDENTIALS, 'Invalid email or password.');

  const passwordOk = await verifyPassword(password, row.password_hash);
  if (!passwordOk) throw new ApiError(401, ErrorCode.INVALID_CREDENTIALS, 'Invalid email or password.');
  if (row.status === 'suspended') {
    throw new ApiError(403, ErrorCode.ACCOUNT_SUSPENDED, 'Your account has been suspended. Please contact an administrator.');
  }

  // Transparently upgrade legacy hashes on successful login.
  if (needsRehash(row.password_hash)) {
    const upgraded = await hashPassword(password);
    await c.env.DB.prepare('UPDATE users SET password_hash = ? WHERE id = ?').bind(upgraded, row.id).run();
  }

  const token = await signAuthToken(row, getJwtSecret(c.env));
  await logActivity(c.env.DB, row.id, 'user.login', 'user', row.id, `${row.name} signed in`);
  return success(c, { token, user: toPublicUser(row) }, 'Signed in successfully.');
});

authRoutes.post('/logout', requireAuth, async (c) => {
  const user = currentUser(c);
  await c.env.DB.prepare(
    "UPDATE users SET token_version = token_version + 1, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?",
  )
    .bind(user.id)
    .run();
  await logActivity(c.env.DB, user.id, 'user.logout', 'user', user.id, `${user.name} signed out`);
  return success(c, null, 'Logged out successfully.');
});

authRoutes.get('/me', requireAuth, async (c) => {
  const user = currentUser(c);
  const row = await c.env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(user.id).first<UserRow>();
  if (!row) throw new ApiError(401, ErrorCode.UNAUTHORIZED, 'This account no longer exists.');
  return success(c, toPublicUser(row));
});
