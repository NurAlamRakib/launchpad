import { Hono } from 'hono';
import type { AppEnv, Role, UserStatus } from '../types';
import { ROLES, USER_STATUSES } from '../types';
import {
  assertOneOf,
  buildMeta,
  escapeLike,
  parseIdParam,
  parsePagination,
  readJsonObject,
  toCsv,
} from '../lib/validate';
import { badRequest, notFound } from '../lib/errors';
import { currentUser, requireAdmin, requireAuth } from '../middleware/auth';
import { success } from '../lib/response';
import { logActivity } from '../services/activity';
import { PROJECT_SELECT, mapProjectCard, type ProjectCardRow } from '../services/projects';

/** /api/admin — analytics, user administration, audit trail and CSV export (admin only). */
export const adminRoutes = new Hono<AppEnv>();
adminRoutes.use('*', requireAuth, requireAdmin);

interface AdminUserRow {
  id: number;
  name: string;
  email: string;
  role: Role;
  status: UserStatus;
  bio: string;
  major: string;
  avatar_url: string | null;
  created_at: string;
  project_count: number;
}

const ADMIN_USER_SELECT = `
SELECT u.id, u.name, u.email, u.role, u.status, u.bio, u.major, u.avatar_url, u.created_at,
       (SELECT COUNT(*) FROM projects p WHERE p.owner_id = u.id) AS project_count
FROM users u
`;

function mapAdminUser(row: AdminUserRow) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    status: row.status,
    bio: row.bio,
    major: row.major,
    avatarUrl: row.avatar_url,
    createdAt: row.created_at,
    projectCount: Number(row.project_count ?? 0),
  };
}

// ---------------------------------------------------------------------------
// GET /api/admin/stats — dashboard aggregates
// ---------------------------------------------------------------------------
adminRoutes.get('/stats', async (c) => {
  const [totalsRow, byCategory, byStatus, topProjects, recentActivity] = await Promise.all([
    c.env.DB.prepare(
      `SELECT
         (SELECT COUNT(*) FROM users) AS users,
         (SELECT COUNT(*) FROM users WHERE role = 'student') AS students,
         (SELECT COUNT(*) FROM users WHERE role = 'admin') AS admins,
         (SELECT COUNT(*) FROM users WHERE status = 'suspended') AS suspended_users,
         (SELECT COUNT(*) FROM projects) AS projects,
         (SELECT COUNT(*) FROM projects WHERE status = 'launched') AS launched,
         (SELECT COUNT(*) FROM categories) AS categories,
         (SELECT COUNT(*) FROM milestones) AS milestones,
         (SELECT COUNT(*) FROM milestones WHERE status = 'completed') AS completed_milestones,
         (SELECT COUNT(*) FROM feedback) AS feedback,
         (SELECT COUNT(*) FROM join_requests WHERE status = 'pending') AS pending_requests,
         (SELECT COUNT(*) FROM bookmarks) AS bookmarks`,
    ).first<Record<string, number>>(),
    c.env.DB.prepare(
      `SELECT c.id, c.name, c.color, COUNT(p.id) AS count
       FROM categories c LEFT JOIN projects p ON p.category_id = c.id
       GROUP BY c.id ORDER BY count DESC, c.name COLLATE NOCASE ASC`,
    ).all<{ id: number; name: string; color: string; count: number }>(),
    c.env.DB.prepare("SELECT status, COUNT(*) AS count FROM projects GROUP BY status").all<{ status: string; count: number }>(),
    c.env.DB.prepare(
      `SELECT p.id, p.title, u.name AS owner_name,
              (SELECT COUNT(*) FROM bookmarks b WHERE b.project_id = p.id) AS bookmark_count,
              (SELECT COUNT(*) FROM feedback f WHERE f.project_id = p.id) AS feedback_count
       FROM projects p JOIN users u ON u.id = p.owner_id
       ORDER BY bookmark_count DESC, feedback_count DESC, p.id ASC LIMIT 5`,
    ).all<{ id: number; title: string; owner_name: string; bookmark_count: number; feedback_count: number }>(),
    c.env.DB.prepare(
      `SELECT al.id, al.action, al.entity_type, al.entity_id, al.summary, al.created_at, u.name AS user_name
       FROM activity_logs al LEFT JOIN users u ON u.id = al.user_id
       ORDER BY al.created_at DESC, al.id DESC LIMIT 8`,
    ).all<{ id: number; action: string; entity_type: string; entity_id: number | null; summary: string; created_at: string; user_name: string | null }>(),
  ]);

  const t = totalsRow ?? {};
  return success(c, {
    totals: {
      users: Number(t.users ?? 0),
      students: Number(t.students ?? 0),
      admins: Number(t.admins ?? 0),
      suspendedUsers: Number(t.suspended_users ?? 0),
      projects: Number(t.projects ?? 0),
      launched: Number(t.launched ?? 0),
      categories: Number(t.categories ?? 0),
      milestones: Number(t.milestones ?? 0),
      completedMilestones: Number(t.completed_milestones ?? 0),
      feedback: Number(t.feedback ?? 0),
      pendingRequests: Number(t.pending_requests ?? 0),
      bookmarks: Number(t.bookmarks ?? 0),
    },
    projectsByCategory: (byCategory.results ?? []).map((r) => ({ id: r.id, name: r.name, color: r.color, count: Number(r.count) })),
    projectsByStatus: (byStatus.results ?? []).map((r) => ({ status: r.status, count: Number(r.count) })),
    topProjects: (topProjects.results ?? []).map((r) => ({
      id: r.id,
      title: r.title,
      ownerName: r.owner_name,
      bookmarkCount: Number(r.bookmark_count),
      feedbackCount: Number(r.feedback_count),
    })),
    recentActivity: (recentActivity.results ?? []).map((r) => ({
      id: r.id,
      action: r.action,
      entityType: r.entity_type,
      entityId: r.entity_id,
      summary: r.summary,
      createdAt: r.created_at,
      userName: r.user_name,
    })),
  });
});

// ---------------------------------------------------------------------------
// GET /api/admin/users — paginated, searchable user directory
// ---------------------------------------------------------------------------
adminRoutes.get('/users', async (c) => {
  const query = c.req.query();
  const pagination = parsePagination(query, { defaultLimit: 10, maxLimit: 50 });
  const q = (query.q ?? '').trim();
  const role = query.role ? assertOneOf(query.role, ROLES, 'role') : undefined;
  const status = query.status ? assertOneOf(query.status, USER_STATUSES, 'status') : undefined;

  const where: string[] = [];
  const params: Array<string | number> = [];
  if (q) {
    const like = `%${escapeLike(q)}%`;
    where.push("(u.name LIKE ? ESCAPE '\\' OR u.email LIKE ? ESCAPE '\\')");
    params.push(like, like);
  }
  if (role) {
    where.push('u.role = ?');
    params.push(role);
  }
  if (status) {
    where.push('u.status = ?');
    params.push(status);
  }
  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

  const [itemsResult, countRow] = await Promise.all([
    c.env.DB.prepare(`${ADMIN_USER_SELECT} ${whereSql} ORDER BY u.created_at DESC, u.id DESC LIMIT ? OFFSET ?`)
      .bind(...params, pagination.limit, pagination.offset)
      .all<AdminUserRow>(),
    c.env.DB.prepare(`SELECT COUNT(*) AS total FROM users u ${whereSql}`)
      .bind(...params)
      .first<{ total: number }>(),
  ]);

  return success(
    c,
    (itemsResult.results ?? []).map(mapAdminUser),
    'OK',
    200,
    buildMeta(pagination.page, pagination.limit, Number(countRow?.total ?? 0)),
  );
});

// ---------------------------------------------------------------------------
// PATCH /api/admin/users/:id — change role and/or status; always revokes tokens
// ---------------------------------------------------------------------------
adminRoutes.patch('/users/:id', async (c) => {
  const admin = currentUser(c);
  const id = parseIdParam(c.req.param('id'));
  const body = await readJsonObject(c.req);

  const hasRole = body.role !== undefined;
  const hasStatus = body.status !== undefined;
  if (!hasRole && !hasStatus) throw badRequest('Provide role and/or status to update.');
  const role = hasRole ? assertOneOf(body.role, ROLES, 'role') : undefined;
  const status = hasStatus ? assertOneOf(body.status, USER_STATUSES, 'status') : undefined;

  const target = await c.env.DB.prepare(`${ADMIN_USER_SELECT} WHERE u.id = ?`).bind(id).first<AdminUserRow>();
  if (!target) throw notFound('User not found.');
  if (target.id === admin.id) throw badRequest('You cannot change your own role or status.');

  await c.env.DB.prepare(
    `UPDATE users
     SET role = ?, status = ?, token_version = token_version + 1, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
     WHERE id = ?`,
  )
    .bind(role ?? target.role, status ?? target.status, id)
    .run();

  if (role && role !== target.role) {
    await logActivity(c.env.DB, admin.id, 'admin.user_role_changed', 'user', id, `Changed ${target.name}'s role from ${target.role} to ${role}`);
  }
  if (status && status !== target.status) {
    await logActivity(
      c.env.DB,
      admin.id,
      status === 'suspended' ? 'admin.user_suspended' : 'admin.user_activated',
      'user',
      id,
      `${status === 'suspended' ? 'Suspended' : 'Reactivated'} ${target.name}'s account`,
    );
  }

  const updated = await c.env.DB.prepare(`${ADMIN_USER_SELECT} WHERE u.id = ?`).bind(id).first<AdminUserRow>();
  return success(c, mapAdminUser(updated as AdminUserRow), 'User updated successfully.');
});

// ---------------------------------------------------------------------------
// GET /api/admin/activity — latest audit entries
// ---------------------------------------------------------------------------
adminRoutes.get('/activity', async (c) => {
  const raw = c.req.query('limit');
  let limit = 25;
  if (raw !== undefined && raw !== '') {
    if (!/^\d+$/.test(raw) || Number(raw) < 1 || Number(raw) > 100) throw badRequest('limit must be an integer between 1 and 100.');
    limit = Number(raw);
  }
  const result = await c.env.DB.prepare(
    `SELECT al.id, al.user_id, al.action, al.entity_type, al.entity_id, al.summary, al.created_at, u.name AS user_name
     FROM activity_logs al LEFT JOIN users u ON u.id = al.user_id
     ORDER BY al.created_at DESC, al.id DESC LIMIT ?`,
  )
    .bind(limit)
    .all<{
      id: number;
      user_id: number | null;
      action: string;
      entity_type: string;
      entity_id: number | null;
      summary: string;
      created_at: string;
      user_name: string | null;
    }>();
  return success(
    c,
    (result.results ?? []).map((r) => ({
      id: r.id,
      userId: r.user_id,
      userName: r.user_name ?? 'System',
      action: r.action,
      entityType: r.entity_type,
      entityId: r.entity_id,
      summary: r.summary,
      createdAt: r.created_at,
    })),
  );
});

// ---------------------------------------------------------------------------
// GET /api/admin/export/projects.csv — spreadsheet export (advanced feature)
// ---------------------------------------------------------------------------
adminRoutes.get('/export/projects.csv', async (c) => {
  const result = await c.env.DB.prepare(`${PROJECT_SELECT} ORDER BY p.created_at DESC, p.id DESC`).all<ProjectCardRow>();
  const rows = (result.results ?? []).map((raw) => {
    const card = mapProjectCard(raw);
    return {
      id: card.id,
      title: card.title,
      status: card.status,
      category: card.category.name,
      owner: card.owner.name,
      progress_percent: card.progress,
      completed_milestones: card.milestoneCompleted,
      total_milestones: card.milestoneTotal,
      team_members: card.memberCount,
      team_size: card.teamSize,
      bookmarks: card.bookmarkCount,
      feedback_count: card.feedbackCount,
      average_rating: card.avgRating,
      featured: card.isFeatured ? 'yes' : 'no',
      created_at: card.createdAt,
    };
  });
  const csv = toCsv(rows, [
    'id',
    'title',
    'status',
    'category',
    'owner',
    'progress_percent',
    'completed_milestones',
    'total_milestones',
    'team_members',
    'team_size',
    'bookmarks',
    'feedback_count',
    'average_rating',
    'featured',
    'created_at',
  ]);
  return c.body(`\uFEFF${csv}`, 200, {
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': 'attachment; filename="launchpad-projects.csv"',
  });
});
