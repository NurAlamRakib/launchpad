import { Hono } from 'hono';
import type { AppEnv } from '../types';
import {
  assertOneOf,
  parseIdParam,
  readJsonObject,
  requireString,
} from '../lib/validate';
import { conflict, forbidden, notFound } from '../lib/errors';
import { currentUser, requireAuth } from '../middleware/auth';
import { created, success } from '../lib/response';
import { logActivity } from '../services/activity';
import { getProjectBrief } from '../services/projects';

/** /api/projects/:id/requests and /api/requests/:id — team join workflow. */
export const requestRoutes = new Hono<AppEnv>();

const REQUEST_STATUSES = ['pending', 'accepted', 'rejected', 'withdrawn'] as const;
type RequestStatus = (typeof REQUEST_STATUSES)[number];

const REQUEST_SELECT = `
SELECT jr.id, jr.project_id, jr.applicant_id, jr.role_wanted, jr.message, jr.status,
       jr.reviewed_by, jr.reviewed_at, jr.created_at, jr.updated_at,
       p.title AS project_title, p.status AS project_status, p.owner_id,
       u.name AS applicant_name, u.avatar_url AS applicant_avatar, u.major AS applicant_major
FROM join_requests jr
JOIN projects p ON p.id = jr.project_id
JOIN users u ON u.id = jr.applicant_id
`;

interface RequestJoinRow {
  id: number;
  project_id: number;
  applicant_id: number;
  role_wanted: string;
  message: string;
  status: RequestStatus;
  reviewed_by: number | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
  project_title: string;
  project_status: string;
  owner_id: number;
  applicant_name: string;
  applicant_avatar: string | null;
  applicant_major: string;
}

function mapRequest(row: RequestJoinRow) {
  return {
    id: row.id,
    projectId: row.project_id,
    projectTitle: row.project_title,
    projectStatus: row.project_status,
    applicantId: row.applicant_id,
    roleWanted: row.role_wanted,
    message: row.message,
    status: row.status,
    reviewedBy: row.reviewed_by,
    reviewedAt: row.reviewed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    applicant: {
      id: row.applicant_id,
      name: row.applicant_name,
      avatarUrl: row.applicant_avatar,
      major: row.applicant_major,
    },
  };
}

async function loadRequest(db: D1Database, id: number): Promise<RequestJoinRow | null> {
  return (await db.prepare(`${REQUEST_SELECT} WHERE jr.id = ?`).bind(id).first<RequestJoinRow>()) ?? null;
}

// ---------------------------------------------------------------------------
// POST /api/projects/:id/requests — apply to join a project team
// ---------------------------------------------------------------------------
requestRoutes.post('/projects/:id/requests', requireAuth, async (c) => {
  const user = currentUser(c);
  const projectId = parseIdParam(c.req.param('id'));
  const body = await readJsonObject(c.req);
  const roleWanted = requireString(body.roleWanted, 'Role you want to join as', { min: 2, max: 40 });
  const message = requireString(body.message, 'Message to the team', { min: 10, max: 600 });

  const project = await getProjectBrief(c.env.DB, projectId);
  if (!project) throw notFound('Project not found.');
  if (project.owner_id === user.id) throw forbidden('You cannot request to join your own project.');
  if (project.status === 'launched' || project.status === 'archived') {
    throw conflict('This project is no longer accepting join requests.');
  }
  if (!project.seeking_members) throw conflict('This project is not looking for new members right now.');

  const member = await c.env.DB.prepare('SELECT id FROM project_members WHERE project_id = ? AND user_id = ?')
    .bind(projectId, user.id)
    .first();
  if (member) throw conflict('You are already a member of this project.');

  const countRow = await c.env.DB.prepare('SELECT COUNT(*) AS count FROM project_members WHERE project_id = ?')
    .bind(projectId)
    .first<{ count: number }>();
  if (Number(countRow?.count ?? 0) >= project.team_size) {
    throw conflict("This project's team is already full.");
  }

  const pending = await c.env.DB.prepare(
    "SELECT id FROM join_requests WHERE project_id = ? AND applicant_id = ? AND status = 'pending'",
  )
    .bind(projectId, user.id)
    .first();
  if (pending) throw conflict('You already have a pending request for this project.');

  let requestId: number;
  try {
    const result = await c.env.DB.prepare(
      'INSERT INTO join_requests (project_id, applicant_id, role_wanted, message) VALUES (?, ?, ?, ?)',
    )
      .bind(projectId, user.id, roleWanted, message)
      .run();
    requestId = Number(result.meta.last_row_id);
  } catch (error) {
    if (String((error as Error).message).includes('UNIQUE')) {
      throw conflict('You already have a pending request for this project.');
    }
    throw error;
  }

  await logActivity(c.env.DB, user.id, 'request.created', 'project', projectId, `${user.name} applied to join "${project.title}" as ${roleWanted}`);
  return created(c, mapRequest((await loadRequest(c.env.DB, requestId)) as RequestJoinRow), 'Join request submitted.');
});

// ---------------------------------------------------------------------------
// GET /api/projects/:id/requests — owner/admin view of applications
// ---------------------------------------------------------------------------
requestRoutes.get('/projects/:id/requests', requireAuth, async (c) => {
  const user = currentUser(c);
  const projectId = parseIdParam(c.req.param('id'));
  const project = await getProjectBrief(c.env.DB, projectId);
  if (!project) throw notFound('Project not found.');
  if (project.owner_id !== user.id && user.role !== 'admin') {
    throw forbidden('Only the project owner or an administrator can view join requests.');
  }

  const statusParam = c.req.query('status');
  const status: RequestStatus | undefined = statusParam
    ? assertOneOf(statusParam, REQUEST_STATUSES, 'status')
    : undefined;

  const sql = `${REQUEST_SELECT} WHERE jr.project_id = ?${status ? ' AND jr.status = ?' : ''}
    ORDER BY CASE jr.status WHEN 'pending' THEN 0 ELSE 1 END, jr.created_at DESC, jr.id DESC`;
  const stmt = status
    ? c.env.DB.prepare(sql).bind(projectId, status)
    : c.env.DB.prepare(sql).bind(projectId);
  const result = await stmt.all<RequestJoinRow>();
  return success(c, (result.results ?? []).map(mapRequest));
});

// ---------------------------------------------------------------------------
// PATCH /api/requests/:id — accept or reject (owner or admin)
// ---------------------------------------------------------------------------
requestRoutes.patch('/requests/:id', requireAuth, async (c) => {
  const user = currentUser(c);
  const requestId = parseIdParam(c.req.param('id'));
  const body = await readJsonObject(c.req);
  const decision = assertOneOf(body.status, ['accepted', 'rejected'] as const, 'status');

  const request = await loadRequest(c.env.DB, requestId);
  if (!request) throw notFound('Join request not found.');
  const project = await getProjectBrief(c.env.DB, request.project_id);
  if (!project) throw notFound('Project not found.');
  if (project.owner_id !== user.id && user.role !== 'admin') {
    throw forbidden('Only the project owner or an administrator can review join requests.');
  }
  if (request.status !== 'pending') throw conflict('This join request has already been processed.');

  const nowSql = "strftime('%Y-%m-%dT%H:%M:%fZ','now')";

  if (decision === 'accepted') {
    const member = await c.env.DB.prepare('SELECT id FROM project_members WHERE project_id = ? AND user_id = ?')
      .bind(request.project_id, request.applicant_id)
      .first();
    if (member) throw conflict('This applicant is already a member of the project.');

    const countRow = await c.env.DB.prepare('SELECT COUNT(*) AS count FROM project_members WHERE project_id = ?')
      .bind(request.project_id)
      .first<{ count: number }>();
    if (Number(countRow?.count ?? 0) >= project.team_size) {
      throw conflict("This project's team is already full.");
    }

    // Both statements run in one D1 batch (transactional): either the applicant
    // joins the team and the request is accepted, or nothing changes.
    await c.env.DB.batch([
      c.env.DB.prepare('INSERT INTO project_members (project_id, user_id, role_title) VALUES (?, ?, ?)').bind(
        request.project_id,
        request.applicant_id,
        request.role_wanted,
      ),
      c.env.DB.prepare(
        `UPDATE join_requests SET status = 'accepted', reviewed_by = ?, reviewed_at = ${nowSql}, updated_at = ${nowSql}
         WHERE id = ? AND status = 'pending'`,
      ).bind(user.id, request.id),
    ]);
  } else {
    await c.env.DB.prepare(
      `UPDATE join_requests SET status = 'rejected', reviewed_by = ?, reviewed_at = ${nowSql}, updated_at = ${nowSql}
       WHERE id = ? AND status = 'pending'`,
    )
      .bind(user.id, request.id)
      .run();
  }

  await logActivity(
    c.env.DB,
    user.id,
    `request.${decision}`,
    'project',
    request.project_id,
    `${decision === 'accepted' ? 'Accepted' : 'Rejected'} ${request.applicant_name}'s request for "${project.title}"`,
  );
  return success(c, mapRequest((await loadRequest(c.env.DB, requestId)) as RequestJoinRow), `Join request ${decision}.`);
});

// ---------------------------------------------------------------------------
// DELETE /api/requests/:id — applicant withdraws a pending request
// ---------------------------------------------------------------------------
requestRoutes.delete('/requests/:id', requireAuth, async (c) => {
  const user = currentUser(c);
  const requestId = parseIdParam(c.req.param('id'));
  const request = await loadRequest(c.env.DB, requestId);
  if (!request) throw notFound('Join request not found.');
  if (request.applicant_id !== user.id) throw forbidden('You can only withdraw your own join request.');
  if (request.status !== 'pending') throw conflict('Only pending join requests can be withdrawn.');

  await c.env.DB.prepare(
    "UPDATE join_requests SET status = 'withdrawn', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?",
  )
    .bind(requestId)
    .run();
  await logActivity(c.env.DB, user.id, 'request.withdrawn', 'project', request.project_id, `Withdrew join request for "${request.project_title}"`);
  return success(c, mapRequest((await loadRequest(c.env.DB, requestId)) as RequestJoinRow), 'Join request withdrawn.');
});
