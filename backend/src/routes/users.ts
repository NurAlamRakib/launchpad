import { Hono } from 'hono';
import type { AppEnv, UserRow } from '../types';
import { toPublicUser } from '../types';
import { ApiError, ErrorCode, badRequest } from '../lib/errors';
import { bytesToBase64, hashPassword, verifyPassword } from '../lib/password';
import {
  detectImageMime,
  optionalText,
  readJsonObject,
  requireString,
  validatePassword,
} from '../lib/validate';
import { currentUser, requireAuth } from '../middleware/auth';
import { success } from '../lib/response';
import { logActivity } from '../services/activity';
import { PROJECT_SELECT, mapProjectCard, type ProjectCardRow } from '../services/projects';

/** /api/users — profile, password, avatar, bookmarks and join-request history. */
export const userRoutes = new Hono<AppEnv>();
userRoutes.use('*', requireAuth);

userRoutes.put('/me', async (c) => {
  const user = currentUser(c);
  const body = await readJsonObject(c.req);

  const name = body.name === undefined ? undefined : requireString(body.name, 'Full name', { min: 2, max: 60 });
  const bio = optionalText(body.bio, 'Bio', { max: 400 });
  const major = optionalText(body.major, 'Major', { max: 80 });

  if (name === undefined && bio === undefined && major === undefined) {
    throw badRequest('Provide at least one field to update: name, bio or major.');
  }

  const current = await c.env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(user.id).first<UserRow>();
  if (!current) throw new ApiError(401, ErrorCode.UNAUTHORIZED, 'This account no longer exists.');

  await c.env.DB.prepare(
    "UPDATE users SET name = ?, bio = ?, major = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?",
  )
    .bind(name ?? current.name, bio ?? current.bio, major ?? current.major, user.id)
    .run();

  const updated = await c.env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(user.id).first<UserRow>();
  return success(c, toPublicUser(updated as UserRow), 'Profile updated successfully.');
});

userRoutes.put('/me/password', async (c) => {
  const user = currentUser(c);
  const body = await readJsonObject(c.req);
  const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
  if (!currentPassword) throw badRequest('Current password is required.');
  const newPassword = validatePassword(body.newPassword, { minLength: 8 });

  const row = await c.env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(user.id).first<UserRow>();
  if (!row) throw new ApiError(401, ErrorCode.UNAUTHORIZED, 'This account no longer exists.');

  const matches = await verifyPassword(currentPassword, row.password_hash);
  if (!matches) throw badRequest('Current password is incorrect.');
  if (currentPassword === newPassword) throw badRequest('New password must be different from the current password.');

  const newHash = await hashPassword(newPassword);
  await c.env.DB.prepare(
    "UPDATE users SET password_hash = ?, token_version = token_version + 1, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?",
  )
    .bind(newHash, user.id)
    .run();

  await logActivity(c.env.DB, user.id, 'user.password_changed', 'user', user.id, `${row.name} changed their password`);
  return success(c, null, 'Password changed. Please sign in again.');
});

userRoutes.post('/me/avatar', async (c) => {
  const user = currentUser(c);

  let form: FormData;
  try {
    form = await c.req.formData();
  } catch {
    throw badRequest('Request must be multipart/form-data containing a "file" field.');
  }
  const file = form.get('file');
  if (!file || typeof file === 'string') throw badRequest('A file field named "file" is required.');

  const maxBytes = Number(c.env.MAX_UPLOAD_BYTES ?? 524288);
  const upload = file as unknown as { size: number; arrayBuffer: () => Promise<ArrayBuffer> };
  if (upload.size <= 0) throw badRequest('The uploaded file is empty.');
  if (upload.size > maxBytes) {
    throw new ApiError(413, ErrorCode.PAYLOAD_TOO_LARGE, `Avatar image must be ${Math.round(maxBytes / 1024)} KB or smaller.`);
  }

  const bytes = new Uint8Array(await upload.arrayBuffer());
  const mime = detectImageMime(bytes);
  if (!mime) {
    throw new ApiError(415, ErrorCode.UNSUPPORTED_MEDIA, 'Only PNG, JPEG or WebP images are accepted.');
  }

  const dataUrl = `data:${mime};base64,${bytesToBase64(bytes)}`;
  await c.env.DB.prepare(
    "UPDATE users SET avatar_url = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?",
  )
    .bind(dataUrl, user.id)
    .run();

  const updated = await c.env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(user.id).first<UserRow>();
  await logActivity(c.env.DB, user.id, 'user.avatar_updated', 'user', user.id, `${user.name} updated their avatar`);
  return success(c, toPublicUser(updated as UserRow), 'Avatar updated successfully.');
});

userRoutes.get('/me/bookmarks', async (c) => {
  const user = currentUser(c);
  const result = await c.env.DB.prepare(
    `${PROJECT_SELECT}
     JOIN bookmarks bx ON bx.project_id = p.id AND bx.user_id = ?
     ORDER BY bx.created_at DESC, bx.id DESC`,
  )
    .bind(user.id)
    .all<ProjectCardRow>();
  return success(c, (result.results ?? []).map(mapProjectCard));
});

userRoutes.get('/me/requests', async (c) => {
  const user = currentUser(c);
  const result = await c.env.DB.prepare(
    `SELECT jr.id, jr.project_id, jr.role_wanted, jr.message, jr.status, jr.created_at, jr.updated_at, jr.reviewed_at,
            p.title AS project_title, p.status AS project_status, p.owner_id,
            c.name AS category_name, c.color AS category_color, u.name AS owner_name
     FROM join_requests jr
     JOIN projects p ON p.id = jr.project_id
     JOIN categories c ON c.id = p.category_id
     JOIN users u ON u.id = p.owner_id
     WHERE jr.applicant_id = ?
     ORDER BY jr.created_at DESC, jr.id DESC`,
  )
    .bind(user.id)
    .all<{
      id: number;
      project_id: number;
      role_wanted: string;
      message: string;
      status: string;
      created_at: string;
      updated_at: string;
      reviewed_at: string | null;
      project_title: string;
      project_status: string;
      owner_id: number;
      category_name: string;
      category_color: string;
      owner_name: string;
    }>();

  const items = (result.results ?? []).map((r) => ({
    id: r.id,
    projectId: r.project_id,
    projectTitle: r.project_title,
    projectStatus: r.project_status,
    projectOwner: { id: r.owner_id, name: r.owner_name },
    category: { name: r.category_name, color: r.category_color },
    roleWanted: r.role_wanted,
    message: r.message,
    status: r.status,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    reviewedAt: r.reviewed_at,
  }));
  return success(c, items);
});
