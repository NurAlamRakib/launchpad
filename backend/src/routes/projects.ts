import { Hono } from 'hono';
import type { AppEnv } from '../types';
import {
  PROJECT_SORTS,
  PROJECT_STATUSES,
  PROJECT_STATUSES_FOR_CREATE,
  type ProjectSort,
  type ProjectStatus,
} from '../types';
import {
  assertOneOf,
  normalizeTags,
  optionalHttpUrl,
  parseIdParam,
  parsePagination,
  readJsonObject,
  requireBoolean,
  requireInt,
  requireString,
  buildMeta,
} from '../lib/validate';
import { badRequest, conflict, forbidden, notFound } from '../lib/errors';
import { currentUser, optionalAuth, requireAdmin, requireAuth } from '../middleware/auth';
import { created, noContent, success } from '../lib/response';
import { logActivity } from '../services/activity';
import {
  getProjectBrief,
  getProjectDetail,
  listProjects,
  syncProjectTags,
} from '../services/projects';

/** /api/projects — catalogue, CRUD, bookmarks, featuring and team roster. */
export const projectRoutes = new Hono<AppEnv>();

interface ProjectInput {
  title: string;
  summary: string;
  description: string;
  categoryId: number;
  status: ProjectStatus;
  teamSize: number;
  seekingMembers: boolean;
  repoUrl: string | null;
  demoUrl: string | null;
  tags: string[];
}

function parseProjectInput(body: Record<string, unknown>, allowedStatuses: readonly ProjectStatus[]): ProjectInput {
  const status = assertOneOf(body.status ?? 'idea', allowedStatuses, 'status');
  return {
    title: requireString(body.title, 'Project title', { min: 4, max: 90 }),
    summary: requireString(body.summary, 'Short summary', { min: 10, max: 220 }),
    description: requireString(body.description, 'Description', { min: 30, max: 6000 }),
    categoryId: requireInt(body.categoryId, 'categoryId', { min: 1 }),
    status,
    teamSize: body.teamSize === undefined ? 6 : requireInt(body.teamSize, 'teamSize', { min: 2, max: 20 }),
    seekingMembers: body.seekingMembers === undefined ? true : requireBoolean(body.seekingMembers, 'seekingMembers'),
    repoUrl: optionalHttpUrl(body.repoUrl, 'Repository URL') ?? null,
    demoUrl: optionalHttpUrl(body.demoUrl, 'Demo URL') ?? null,
    tags: normalizeTags(body.tags),
  };
}

async function assertCategoryExists(db: D1Database, categoryId: number): Promise<void> {
  const category = await db.prepare('SELECT id FROM categories WHERE id = ?').bind(categoryId).first();
  if (!category) throw badRequest('Selected category does not exist.');
}

interface MemberJoinRow {
  id: number;
  project_id: number;
  user_id: number;
  role_title: string;
  joined_at: string;
  name: string;
  avatar_url: string | null;
  major: string;
}

interface MemberDto {
  id: number;
  projectId: number;
  userId: number;
  name: string;
  avatarUrl: string | null;
  major: string;
  roleTitle: string;
  joinedAt: string;
  isOwner: boolean;
}

function mapMember(row: MemberJoinRow, ownerId: number): MemberDto {
  return {
    id: row.id,
    projectId: row.project_id,
    userId: row.user_id,
    name: row.name,
    avatarUrl: row.avatar_url,
    major: row.major,
    roleTitle: row.role_title,
    joinedAt: row.joined_at,
    isOwner: row.user_id === ownerId,
  };
}

async function fetchMember(db: D1Database, memberId: number): Promise<MemberJoinRow | null> {
  return (
    (await db
      .prepare(
        `SELECT pm.id, pm.project_id, pm.user_id, pm.role_title, pm.joined_at, u.name, u.avatar_url, u.major
         FROM project_members pm JOIN users u ON u.id = pm.user_id WHERE pm.id = ?`,
      )
      .bind(memberId)
      .first<MemberJoinRow>()) ?? null
  );
}

// ---------------------------------------------------------------------------
// GET /api/projects — public catalogue with search, filters, sort & pagination
// ---------------------------------------------------------------------------
projectRoutes.get('/', async (c) => {
  const query = c.req.query();
  const pagination = parsePagination(query, { defaultLimit: 9, maxLimit: 50 });
  const sort = query.sort ? assertOneOf(query.sort, PROJECT_SORTS, 'sort') : ('newest' as ProjectSort);
  const status = query.status ? assertOneOf(query.status, PROJECT_STATUSES, 'status') : undefined;
  const q = (query.q ?? '').trim();
  const tag = (query.tag ?? '').trim();
  const category = (query.category ?? '').trim();

  let featured: boolean | undefined;
  if (query.featured !== undefined && query.featured !== '') {
    if (query.featured === '1' || query.featured === 'true') featured = true;
    else if (query.featured === '0' || query.featured === 'false') featured = false;
    else throw badRequest('featured must be true or false.');
  }

  let ownerId: number | undefined;
  if (query.ownerId !== undefined && query.ownerId !== '') {
    if (!/^\d+$/.test(query.ownerId) || Number(query.ownerId) < 1) throw badRequest('ownerId must be a positive integer.');
    ownerId = Number(query.ownerId);
  }

  const { items, total } = await listProjects(c.env.DB, {
    q: q.length > 0 ? q : undefined,
    category: category.length > 0 ? category : undefined,
    status,
    tag: tag.length > 0 ? tag : undefined,
    featured,
    ownerId,
    sort,
    page: pagination.page,
    limit: pagination.limit,
    offset: pagination.offset,
  });

  return success(c, items, 'OK', 200, buildMeta(pagination.page, pagination.limit, total));
});

// ---------------------------------------------------------------------------
// POST /api/projects — create a project (owner is added to the team as Founder)
// ---------------------------------------------------------------------------
projectRoutes.post('/', requireAuth, async (c) => {
  const user = currentUser(c);
  const body = await readJsonObject(c.req);
  const input = parseProjectInput(body, PROJECT_STATUSES_FOR_CREATE);
  await assertCategoryExists(c.env.DB, input.categoryId);

  const result = await c.env.DB.prepare(
    `INSERT INTO projects (title, summary, description, category_id, owner_id, status, team_size, seeking_members, repo_url, demo_url)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      input.title,
      input.summary,
      input.description,
      input.categoryId,
      user.id,
      input.status,
      input.teamSize,
      input.seekingMembers ? 1 : 0,
      input.repoUrl,
      input.demoUrl,
    )
    .run();

  const projectId = Number(result.meta.last_row_id);
  await c.env.DB.prepare('INSERT INTO project_members (project_id, user_id, role_title) VALUES (?, ?, ?)')
    .bind(projectId, user.id, 'Founder')
    .run();
  await syncProjectTags(c.env.DB, projectId, input.tags);
  await logActivity(c.env.DB, user.id, 'project.created', 'project', projectId, `Created project "${input.title}"`);

  const detail = await getProjectDetail(c.env.DB, projectId, { id: user.id, role: user.role });
  return created(c, detail, 'Project created successfully.');
});

// ---------------------------------------------------------------------------
// GET /api/projects/:id — project detail, personalised for the signed-in user
// ---------------------------------------------------------------------------
projectRoutes.get('/:id', optionalAuth, async (c) => {
  const id = parseIdParam(c.req.param('id'));
  const viewer = c.get('user');
  const detail = await getProjectDetail(c.env.DB, id, viewer ? { id: viewer.id, role: viewer.role } : undefined);
  if (!detail) throw notFound('Project not found.');
  return success(c, detail);
});

// ---------------------------------------------------------------------------
// PUT /api/projects/:id — full update (owner or admin)
// ---------------------------------------------------------------------------
projectRoutes.put('/:id', requireAuth, async (c) => {
  const user = currentUser(c);
  const id = parseIdParam(c.req.param('id'));
  const project = await getProjectBrief(c.env.DB, id);
  if (!project) throw notFound('Project not found.');
  if (project.owner_id !== user.id && user.role !== 'admin') {
    throw forbidden('Only the project owner or an administrator can update this project.');
  }

  const body = await readJsonObject(c.req);
  const input = parseProjectInput(body, PROJECT_STATUSES);
  await assertCategoryExists(c.env.DB, input.categoryId);

  const memberCountRow = await c.env.DB.prepare('SELECT COUNT(*) AS count FROM project_members WHERE project_id = ?')
    .bind(id)
    .first<{ count: number }>();
  const memberCount = Number(memberCountRow?.count ?? 0);
  if (input.teamSize < memberCount) {
    throw badRequest(`teamSize cannot be lower than the current number of team members (${memberCount}).`);
  }

  await c.env.DB.prepare(
    `UPDATE projects
     SET title = ?, summary = ?, description = ?, category_id = ?, status = ?, team_size = ?,
         seeking_members = ?, repo_url = ?, demo_url = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
     WHERE id = ?`,
  )
    .bind(
      input.title,
      input.summary,
      input.description,
      input.categoryId,
      input.status,
      input.teamSize,
      input.seekingMembers ? 1 : 0,
      input.repoUrl,
      input.demoUrl,
      id,
    )
    .run();

  await syncProjectTags(c.env.DB, id, input.tags);
  await logActivity(c.env.DB, user.id, 'project.updated', 'project', id, `Updated project "${input.title}"`);

  const detail = await getProjectDetail(c.env.DB, id, { id: user.id, role: user.role });
  return success(c, detail, 'Project updated successfully.');
});

// ---------------------------------------------------------------------------
// DELETE /api/projects/:id — delete (owner or admin); related rows cascade
// ---------------------------------------------------------------------------
projectRoutes.delete('/:id', requireAuth, async (c) => {
  const user = currentUser(c);
  const id = parseIdParam(c.req.param('id'));
  const project = await getProjectBrief(c.env.DB, id);
  if (!project) throw notFound('Project not found.');
  if (project.owner_id !== user.id && user.role !== 'admin') {
    throw forbidden('Only the project owner or an administrator can delete this project.');
  }

  await c.env.DB.prepare('DELETE FROM projects WHERE id = ?').bind(id).run();
  await logActivity(c.env.DB, user.id, 'project.deleted', 'project', id, `Deleted project "${project.title}"`);
  return noContent(c);
});

// ---------------------------------------------------------------------------
// PATCH /api/projects/:id/feature — feature / unfeature (admin only)
// ---------------------------------------------------------------------------
projectRoutes.patch('/:id/feature', requireAuth, requireAdmin, async (c) => {
  const user = currentUser(c);
  const id = parseIdParam(c.req.param('id'));
  const project = await getProjectBrief(c.env.DB, id);
  if (!project) throw notFound('Project not found.');

  const body = await readJsonObject(c.req);
  const featured = requireBoolean(body.featured, 'featured');

  await c.env.DB.prepare(
    "UPDATE projects SET is_featured = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?",
  )
    .bind(featured ? 1 : 0, id)
    .run();
  await logActivity(
    c.env.DB,
    user.id,
    featured ? 'project.featured' : 'project.unfeatured',
    'project',
    id,
    `${featured ? 'Featured' : 'Unfeatured'} project "${project.title}"`,
  );
  return success(c, { id, isFeatured: featured }, featured ? 'Project featured.' : 'Project removed from featured.');
});

// ---------------------------------------------------------------------------
// Bookmarks
// ---------------------------------------------------------------------------
projectRoutes.post('/:id/bookmark', requireAuth, async (c) => {
  const user = currentUser(c);
  const id = parseIdParam(c.req.param('id'));
  const project = await getProjectBrief(c.env.DB, id);
  if (!project) throw notFound('Project not found.');

  const result = await c.env.DB.prepare('INSERT OR IGNORE INTO bookmarks (project_id, user_id) VALUES (?, ?)')
    .bind(id, user.id)
    .run();
  if (Number(result.meta.changes ?? 0) > 0) {
    await logActivity(c.env.DB, user.id, 'project.bookmarked', 'project', id, `Bookmarked "${project.title}"`);
  }
  const count = await c.env.DB.prepare('SELECT COUNT(*) AS count FROM bookmarks WHERE project_id = ?')
    .bind(id)
    .first<{ count: number }>();
  return success(c, { projectId: id, bookmarked: true, bookmarkCount: Number(count?.count ?? 0) }, 'Project bookmarked.');
});

projectRoutes.delete('/:id/bookmark', requireAuth, async (c) => {
  const user = currentUser(c);
  const id = parseIdParam(c.req.param('id'));
  const project = await getProjectBrief(c.env.DB, id);
  if (!project) throw notFound('Project not found.');
  await c.env.DB.prepare('DELETE FROM bookmarks WHERE project_id = ? AND user_id = ?').bind(id, user.id).run();
  return noContent(c);
});

// ---------------------------------------------------------------------------
// Team roster (project_members)
// ---------------------------------------------------------------------------
projectRoutes.get('/:id/members', async (c) => {
  const id = parseIdParam(c.req.param('id'));
  const project = await getProjectBrief(c.env.DB, id);
  if (!project) throw notFound('Project not found.');
  const result = await c.env.DB.prepare(
    `SELECT pm.id, pm.project_id, pm.user_id, pm.role_title, pm.joined_at, u.name, u.avatar_url, u.major
     FROM project_members pm JOIN users u ON u.id = pm.user_id
     WHERE pm.project_id = ?
     ORDER BY CASE WHEN pm.user_id = ? THEN 0 ELSE 1 END, pm.joined_at ASC, pm.id ASC`,
  )
    .bind(id, project.owner_id)
    .all<MemberJoinRow>();
  return success(c, (result.results ?? []).map((row) => mapMember(row, project.owner_id)));
});

projectRoutes.post('/:id/members', requireAuth, async (c) => {
  const user = currentUser(c);
  const id = parseIdParam(c.req.param('id'));
  const project = await getProjectBrief(c.env.DB, id);
  if (!project) throw notFound('Project not found.');
  if (project.owner_id !== user.id && user.role !== 'admin') {
    throw forbidden('Only the project owner or an administrator can add team members.');
  }

  const body = await readJsonObject(c.req);
  const userId = requireInt(body.userId, 'userId', { min: 1 });
  const roleTitle = requireString(body.roleTitle, 'Role title', { min: 2, max: 40 });

  const target = await c.env.DB.prepare('SELECT id, name, status FROM users WHERE id = ?')
    .bind(userId)
    .first<{ id: number; name: string; status: string }>();
  if (!target) throw notFound('User not found.');
  if (target.status !== 'active') throw badRequest('Suspended users cannot be added to a project team.');

  const existing = await c.env.DB.prepare('SELECT id FROM project_members WHERE project_id = ? AND user_id = ?')
    .bind(id, userId)
    .first();
  if (existing) throw conflict('This user is already a member of the project.');

  const countRow = await c.env.DB.prepare('SELECT COUNT(*) AS count FROM project_members WHERE project_id = ?')
    .bind(id)
    .first<{ count: number }>();
  if (Number(countRow?.count ?? 0) >= project.team_size) {
    throw conflict(`This project's team is already full (${project.team_size} members).`);
  }

  const result = await c.env.DB.prepare('INSERT INTO project_members (project_id, user_id, role_title) VALUES (?, ?, ?)')
    .bind(id, userId, roleTitle)
    .run();
  const memberId = Number(result.meta.last_row_id);

  // If the user had a pending request, accepting the direct add closes it.
  await c.env.DB.prepare(
    `UPDATE join_requests
     SET status = 'accepted', reviewed_by = ?, reviewed_at = strftime('%Y-%m-%dT%H:%M:%fZ','now'),
         updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
     WHERE project_id = ? AND applicant_id = ? AND status = 'pending'`,
  )
    .bind(user.id, id, userId)
    .run();

  await logActivity(c.env.DB, user.id, 'member.added', 'project', id, `Added ${target.name} to "${project.title}" as ${roleTitle}`);
  const member = await fetchMember(c.env.DB, memberId);
  return created(c, mapMember(member as MemberJoinRow, project.owner_id), 'Team member added.');
});

projectRoutes.put('/:id/members/:memberId', requireAuth, async (c) => {
  const user = currentUser(c);
  const id = parseIdParam(c.req.param('id'));
  const memberId = parseIdParam(c.req.param('memberId'), 'memberId');
  const project = await getProjectBrief(c.env.DB, id);
  if (!project) throw notFound('Project not found.');
  if (project.owner_id !== user.id && user.role !== 'admin') {
    throw forbidden('Only the project owner or an administrator can change team roles.');
  }

  const member = await fetchMember(c.env.DB, memberId);
  if (!member || member.project_id !== id) throw notFound('Team member not found.');

  const body = await readJsonObject(c.req);
  const roleTitle = requireString(body.roleTitle, 'Role title', { min: 2, max: 40 });
  await c.env.DB.prepare('UPDATE project_members SET role_title = ? WHERE id = ?').bind(roleTitle, memberId).run();
  await logActivity(c.env.DB, user.id, 'member.role_updated', 'project', id, `Changed ${member.name}'s role to ${roleTitle}`);

  const updated = await fetchMember(c.env.DB, memberId);
  return success(c, mapMember(updated as MemberJoinRow, project.owner_id), 'Team role updated.');
});

projectRoutes.delete('/:id/members/:memberId', requireAuth, async (c) => {
  const user = currentUser(c);
  const id = parseIdParam(c.req.param('id'));
  const memberId = parseIdParam(c.req.param('memberId'), 'memberId');
  const project = await getProjectBrief(c.env.DB, id);
  if (!project) throw notFound('Project not found.');

  const member = await fetchMember(c.env.DB, memberId);
  if (!member || member.project_id !== id) throw notFound('Team member not found.');
  if (member.user_id === project.owner_id) {
    throw forbidden('The project owner cannot be removed from the team.');
  }

  const isOwner = project.owner_id === user.id;
  const isAdmin = user.role === 'admin';
  const isSelf = member.user_id === user.id;
  if (!isOwner && !isAdmin && !isSelf) {
    throw forbidden('Only the project owner, an administrator, or the member themselves can remove this member.');
  }

  await c.env.DB.prepare('DELETE FROM project_members WHERE id = ?').bind(memberId).run();
  await logActivity(c.env.DB, user.id, 'member.removed', 'project', id, `Removed ${member.name} from "${project.title}"`);
  return noContent(c);
});
