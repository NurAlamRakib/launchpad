import { Hono } from 'hono';
import type { AppEnv, Role } from '../types';
import { parseIdParam, readJsonObject, requireInt, requireString } from '../lib/validate';
import { forbidden, notFound } from '../lib/errors';
import { currentUser, requireAuth } from '../middleware/auth';
import { created, noContent, success } from '../lib/response';
import { logActivity } from '../services/activity';
import { getProjectBrief } from '../services/projects';

/** /api/projects/:id/feedback and /api/feedback/:id — community reviews & ratings. */
export const feedbackRoutes = new Hono<AppEnv>();

const FEEDBACK_SELECT = `
SELECT f.id, f.project_id, f.author_id, f.body, f.rating, f.created_at, f.updated_at,
       u.name AS author_name, u.avatar_url AS author_avatar, u.role AS author_role
FROM feedback f JOIN users u ON u.id = f.author_id
`;

interface FeedbackJoinRow {
  id: number;
  project_id: number;
  author_id: number;
  body: string;
  rating: number | null;
  created_at: string;
  updated_at: string;
  author_name: string;
  author_avatar: string | null;
  author_role: Role;
}

function mapFeedback(row: FeedbackJoinRow) {
  return {
    id: row.id,
    projectId: row.project_id,
    body: row.body,
    rating: row.rating,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    author: {
      id: row.author_id,
      name: row.author_name,
      avatarUrl: row.author_avatar,
      role: row.author_role,
    },
  };
}

async function loadFeedback(db: D1Database, id: number): Promise<FeedbackJoinRow | null> {
  return (await db.prepare(`${FEEDBACK_SELECT} WHERE f.id = ?`).bind(id).first<FeedbackJoinRow>()) ?? null;
}

function parseRating(value: unknown): number | null {
  if (value === undefined || value === null || value === '') return null;
  return requireInt(value, 'rating', { min: 1, max: 5 });
}

// ---------------------------------------------------------------------------
// GET /api/projects/:id/feedback — public list, newest first
// ---------------------------------------------------------------------------
feedbackRoutes.get('/projects/:id/feedback', async (c) => {
  const projectId = parseIdParam(c.req.param('id'));
  const project = await getProjectBrief(c.env.DB, projectId);
  if (!project) throw notFound('Project not found.');
  const result = await c.env.DB.prepare(
    `${FEEDBACK_SELECT} WHERE f.project_id = ? ORDER BY f.created_at DESC, f.id DESC`,
  )
    .bind(projectId)
    .all<FeedbackJoinRow>();
  return success(c, (result.results ?? []).map(mapFeedback));
});

// ---------------------------------------------------------------------------
// POST /api/projects/:id/feedback — signed-in users, except the project owner
// ---------------------------------------------------------------------------
feedbackRoutes.post('/projects/:id/feedback', requireAuth, async (c) => {
  const user = currentUser(c);
  const projectId = parseIdParam(c.req.param('id'));
  const project = await getProjectBrief(c.env.DB, projectId);
  if (!project) throw notFound('Project not found.');
  if (project.owner_id === user.id) throw forbidden('You cannot leave feedback on your own project.');

  const body = await readJsonObject(c.req);
  const feedbackBody = requireString(body.body, 'Feedback', { min: 5, max: 1000 });
  const rating = parseRating(body.rating);

  const result = await c.env.DB.prepare('INSERT INTO feedback (project_id, author_id, body, rating) VALUES (?, ?, ?, ?)')
    .bind(projectId, user.id, feedbackBody, rating)
    .run();
  const feedbackId = Number(result.meta.last_row_id);
  await logActivity(c.env.DB, user.id, 'feedback.created', 'feedback', feedbackId, `Left feedback on "${project.title}"`);
  return created(c, mapFeedback((await loadFeedback(c.env.DB, feedbackId)) as FeedbackJoinRow), 'Feedback submitted.');
});

// ---------------------------------------------------------------------------
// PUT /api/feedback/:id — author or admin
// ---------------------------------------------------------------------------
feedbackRoutes.put('/feedback/:id', requireAuth, async (c) => {
  const user = currentUser(c);
  const id = parseIdParam(c.req.param('id'));
  const existing = await loadFeedback(c.env.DB, id);
  if (!existing) throw notFound('Feedback not found.');
  if (existing.author_id !== user.id && user.role !== 'admin') {
    throw forbidden('Only the author of this feedback or an administrator can edit it.');
  }

  const body = await readJsonObject(c.req);
  const feedbackBody = requireString(body.body, 'Feedback', { min: 5, max: 1000 });
  const rating = parseRating(body.rating);

  await c.env.DB.prepare(
    "UPDATE feedback SET body = ?, rating = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?",
  )
    .bind(feedbackBody, rating, id)
    .run();
  await logActivity(c.env.DB, user.id, 'feedback.updated', 'feedback', id, 'Updated project feedback');
  return success(c, mapFeedback((await loadFeedback(c.env.DB, id)) as FeedbackJoinRow), 'Feedback updated.');
});

// ---------------------------------------------------------------------------
// DELETE /api/feedback/:id — author or admin
// ---------------------------------------------------------------------------
feedbackRoutes.delete('/feedback/:id', requireAuth, async (c) => {
  const user = currentUser(c);
  const id = parseIdParam(c.req.param('id'));
  const existing = await loadFeedback(c.env.DB, id);
  if (!existing) throw notFound('Feedback not found.');
  if (existing.author_id !== user.id && user.role !== 'admin') {
    throw forbidden('Only the author of this feedback or an administrator can delete it.');
  }
  await c.env.DB.prepare('DELETE FROM feedback WHERE id = ?').bind(id).run();
  await logActivity(c.env.DB, user.id, 'feedback.deleted', 'feedback', id, `Deleted feedback on project #${existing.project_id}`);
  return noContent(c);
});
