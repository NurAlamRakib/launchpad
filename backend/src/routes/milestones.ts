import { Hono } from 'hono';
import type { AppEnv } from '../types';
import { MILESTONE_STATUSES, type MilestoneStatus } from '../types';
import {
  assertOneOf,
  optionalDateOnly,
  optionalText,
  parseIdParam,
  readJsonObject,
  requireString,
} from '../lib/validate';
import { forbidden, notFound } from '../lib/errors';
import { currentUser, requireAuth } from '../middleware/auth';
import { created, noContent, success } from '../lib/response';
import { logActivity } from '../services/activity';
import { getProjectBrief, mapMilestone, type MilestoneRow } from '../services/projects';

/** /api/projects/:id/milestones and /api/milestones/:id — delivery plan of a project. */
export const milestoneRoutes = new Hono<AppEnv>();

const NOW_SQL = "strftime('%Y-%m-%dT%H:%M:%fZ','now')";

async function loadMilestone(db: D1Database, id: number): Promise<MilestoneRow | null> {
  return (await db.prepare('SELECT * FROM milestones WHERE id = ?').bind(id).first<MilestoneRow>()) ?? null;
}

// ---------------------------------------------------------------------------
// GET /api/projects/:id/milestones — public
// ---------------------------------------------------------------------------
milestoneRoutes.get('/projects/:id/milestones', async (c) => {
  const projectId = parseIdParam(c.req.param('id'));
  const project = await getProjectBrief(c.env.DB, projectId);
  if (!project) throw notFound('Project not found.');

  const result = await c.env.DB.prepare(
    'SELECT * FROM milestones WHERE project_id = ? ORDER BY (due_date IS NULL), due_date ASC, id ASC',
  )
    .bind(projectId)
    .all<MilestoneRow>();
  const today = new Date().toISOString().slice(0, 10);
  return success(c, (result.results ?? []).map((row) => mapMilestone(row, today)));
});

// ---------------------------------------------------------------------------
// POST /api/projects/:id/milestones — owner or admin
// ---------------------------------------------------------------------------
milestoneRoutes.post('/projects/:id/milestones', requireAuth, async (c) => {
  const user = currentUser(c);
  const projectId = parseIdParam(c.req.param('id'));
  const project = await getProjectBrief(c.env.DB, projectId);
  if (!project) throw notFound('Project not found.');
  if (project.owner_id !== user.id && user.role !== 'admin') {
    throw forbidden('Only the project owner or an administrator can add milestones.');
  }

  const body = await readJsonObject(c.req);
  const title = requireString(body.title, 'Milestone title', { min: 3, max: 100 });
  const description = optionalText(body.description, 'Milestone description', { max: 600 }) ?? '';
  const dueDate = optionalDateOnly(body.dueDate, 'Due date') ?? null;
  const status: MilestoneStatus =
    body.status === undefined ? 'planned' : assertOneOf(body.status, MILESTONE_STATUSES, 'status');

  const completedSql = status === 'completed' ? NOW_SQL : 'NULL';
  const result = await c.env.DB.prepare(
    `INSERT INTO milestones (project_id, title, description, due_date, status, created_by, completed_at)
     VALUES (?, ?, ?, ?, ?, ?, ${completedSql})`,
  )
    .bind(projectId, title, description, dueDate, status, user.id)
    .run();

  const milestoneId = Number(result.meta.last_row_id);
  await logActivity(c.env.DB, user.id, 'milestone.created', 'milestone', milestoneId, `Added milestone "${title}" to "${project.title}"`);
  return created(c, mapMilestone((await loadMilestone(c.env.DB, milestoneId)) as MilestoneRow), 'Milestone created.');
});

// ---------------------------------------------------------------------------
// PUT /api/milestones/:id — full update (owner or admin)
// ---------------------------------------------------------------------------
milestoneRoutes.put('/milestones/:id', requireAuth, async (c) => {
  const user = currentUser(c);
  const id = parseIdParam(c.req.param('id'));
  const milestone = await loadMilestone(c.env.DB, id);
  if (!milestone) throw notFound('Milestone not found.');
  const project = await getProjectBrief(c.env.DB, milestone.project_id);
  if (!project) throw notFound('Project not found.');
  if (project.owner_id !== user.id && user.role !== 'admin') {
    throw forbidden('Only the project owner or an administrator can edit milestone details.');
  }

  const body = await readJsonObject(c.req);
  const title = requireString(body.title, 'Milestone title', { min: 3, max: 100 });
  const description = optionalText(body.description, 'Milestone description', { max: 600 }) ?? '';
  const dueDate = optionalDateOnly(body.dueDate, 'Due date') ?? null;
  const status: MilestoneStatus =
    body.status === undefined ? milestone.status : assertOneOf(body.status, MILESTONE_STATUSES, 'status');

  // completed_at is kept while the milestone stays completed, cleared otherwise.
  const completedAtSql =
    status === 'completed'
      ? `COALESCE(completed_at, ${NOW_SQL})`
      : 'NULL';

  await c.env.DB.prepare(
    `UPDATE milestones
     SET title = ?, description = ?, due_date = ?, status = ?, completed_at = ${completedAtSql}, updated_at = ${NOW_SQL}
     WHERE id = ?`,
  )
    .bind(title, description, dueDate, status, id)
    .run();

  await logActivity(c.env.DB, user.id, 'milestone.updated', 'milestone', id, `Updated milestone "${title}"`);
  return success(c, mapMilestone((await loadMilestone(c.env.DB, id)) as MilestoneRow), 'Milestone updated.');
});

// ---------------------------------------------------------------------------
// PATCH /api/milestones/:id/status — owner, project member or admin
// ---------------------------------------------------------------------------
milestoneRoutes.patch('/milestones/:id/status', requireAuth, async (c) => {
  const user = currentUser(c);
  const id = parseIdParam(c.req.param('id'));
  const milestone = await loadMilestone(c.env.DB, id);
  if (!milestone) throw notFound('Milestone not found.');
  const project = await getProjectBrief(c.env.DB, milestone.project_id);
  if (!project) throw notFound('Project not found.');

  const isOwner = project.owner_id === user.id;
  const isAdmin = user.role === 'admin';
  let isMember = isOwner || isAdmin;
  if (!isMember) {
    const member = await c.env.DB.prepare('SELECT id FROM project_members WHERE project_id = ? AND user_id = ?')
      .bind(project.id, user.id)
      .first();
    isMember = Boolean(member);
  }
  if (!isMember) {
    throw forbidden('Only the project owner, team members, or an administrator can update milestone status.');
  }

  const body = await readJsonObject(c.req);
  const status = assertOneOf(body.status, MILESTONE_STATUSES, 'status');
  if (status === milestone.status) {
    // Idempotent: no write needed, return the current representation.
    return success(c, mapMilestone(milestone), 'Milestone status unchanged.');
  }

  const completedAtSql = status === 'completed' ? `COALESCE(completed_at, ${NOW_SQL})` : 'NULL';
  await c.env.DB.prepare(
    `UPDATE milestones SET status = ?, completed_at = ${completedAtSql}, updated_at = ${NOW_SQL} WHERE id = ?`,
  )
    .bind(status, id)
    .run();

  await logActivity(c.env.DB, user.id, 'milestone.status_updated', 'milestone', id, `Moved "${milestone.title}" to ${status}`);
  return success(c, mapMilestone((await loadMilestone(c.env.DB, id)) as MilestoneRow), 'Milestone status updated.');
});

// ---------------------------------------------------------------------------
// DELETE /api/milestones/:id — owner or admin
// ---------------------------------------------------------------------------
milestoneRoutes.delete('/milestones/:id', requireAuth, async (c) => {
  const user = currentUser(c);
  const id = parseIdParam(c.req.param('id'));
  const milestone = await loadMilestone(c.env.DB, id);
  if (!milestone) throw notFound('Milestone not found.');
  const project = await getProjectBrief(c.env.DB, milestone.project_id);
  if (!project) throw notFound('Project not found.');
  if (project.owner_id !== user.id && user.role !== 'admin') {
    throw forbidden('Only the project owner or an administrator can delete milestones.');
  }
  await c.env.DB.prepare('DELETE FROM milestones WHERE id = ?').bind(id).run();
  await logActivity(c.env.DB, user.id, 'milestone.deleted', 'milestone', id, `Deleted milestone "${milestone.title}"`);
  return noContent(c);
});
