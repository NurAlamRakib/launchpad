import type { ProjectSort, ProjectStatus, Role } from '../types';
import { calculateProgress, escapeLike } from '../lib/validate';
import { uniqueSlug } from './activity';

/** Columns shared by project list cards and the project detail view. */
export const PROJECT_SELECT = `
SELECT
  p.id, p.title, p.summary, p.description, p.status, p.team_size, p.seeking_members,
  p.repo_url, p.demo_url, p.is_featured, p.created_at, p.updated_at,
  c.id AS category_id, c.name AS category_name, c.color AS category_color, c.slug AS category_slug,
  u.id AS owner_id, u.name AS owner_name, u.avatar_url AS owner_avatar,
  (SELECT COUNT(*) FROM project_members pm WHERE pm.project_id = p.id) AS member_count,
  (SELECT COUNT(*) FROM milestones m WHERE m.project_id = p.id) AS milestone_total,
  (SELECT COUNT(*) FROM milestones m WHERE m.project_id = p.id AND m.status = 'completed') AS milestone_completed,
  (SELECT COUNT(*) FROM bookmarks b WHERE b.project_id = p.id) AS bookmark_count,
  (SELECT COUNT(*) FROM feedback f WHERE f.project_id = p.id) AS feedback_count,
  COALESCE((SELECT ROUND(AVG(f.rating), 1) FROM feedback f WHERE f.project_id = p.id AND f.rating IS NOT NULL), 0) AS avg_rating
FROM projects p
JOIN categories c ON c.id = p.category_id
JOIN users u ON u.id = p.owner_id
`;

export interface ProjectCardRow {
  id: number;
  title: string;
  summary: string;
  description: string;
  status: ProjectStatus;
  team_size: number;
  seeking_members: number;
  repo_url: string | null;
  demo_url: string | null;
  is_featured: number;
  created_at: string;
  updated_at: string;
  category_id: number;
  category_name: string;
  category_color: string;
  category_slug: string;
  owner_id: number;
  owner_name: string;
  owner_avatar: string | null;
  member_count: number;
  milestone_total: number;
  milestone_completed: number;
  bookmark_count: number;
  feedback_count: number;
  avg_rating: number;
}

export interface ProjectCard {
  id: number;
  title: string;
  summary: string;
  status: ProjectStatus;
  isFeatured: boolean;
  teamSize: number;
  seekingMembers: boolean;
  createdAt: string;
  updatedAt: string;
  category: { id: number; name: string; color: string; slug: string };
  owner: { id: number; name: string; avatarUrl: string | null };
  memberCount: number;
  milestoneTotal: number;
  milestoneCompleted: number;
  progress: number;
  bookmarkCount: number;
  feedbackCount: number;
  avgRating: number;
}

export function mapProjectCard(row: ProjectCardRow): ProjectCard {
  return {
    id: row.id,
    title: row.title,
    summary: row.summary,
    status: row.status,
    isFeatured: Boolean(row.is_featured),
    teamSize: row.team_size,
    seekingMembers: Boolean(row.seeking_members),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    category: { id: row.category_id, name: row.category_name, color: row.category_color, slug: row.category_slug },
    owner: { id: row.owner_id, name: row.owner_name, avatarUrl: row.owner_avatar },
    memberCount: row.member_count,
    milestoneTotal: row.milestone_total,
    milestoneCompleted: row.milestone_completed,
    progress: calculateProgress(row.milestone_completed, row.milestone_total),
    bookmarkCount: row.bookmark_count,
    feedbackCount: row.feedback_count,
    avgRating: Number(row.avg_rating ?? 0),
  };
}

export interface ProjectListFilters {
  q?: string;
  category?: string;
  status?: ProjectStatus;
  tag?: string;
  featured?: boolean;
  ownerId?: number;
  sort: ProjectSort;
  page: number;
  limit: number;
  offset: number;
}

const ORDER_BY: Record<ProjectSort, string> = {
  newest: 'p.created_at DESC, p.id DESC',
  oldest: 'p.created_at ASC, p.id ASC',
  popular: 'bookmark_count DESC, feedback_count DESC, avg_rating DESC, p.id DESC',
  title: 'p.title COLLATE NOCASE ASC, p.id ASC',
};

/** Paginated, filtered project catalogue. All user input is bound as parameters. */
export async function listProjects(
  db: D1Database,
  filters: ProjectListFilters,
): Promise<{ items: ProjectCard[]; total: number }> {
  const where: string[] = [];
  const params: Array<string | number> = [];

  if (filters.q) {
    const like = `%${escapeLike(filters.q)}%`;
    where.push(`(p.title LIKE ? ESCAPE '\\' OR p.summary LIKE ? ESCAPE '\\' OR p.description LIKE ? ESCAPE '\\')`);
    params.push(like, like, like);
  }
  if (filters.category) {
    where.push('c.slug = ?');
    params.push(filters.category);
  }
  if (filters.status) {
    where.push('p.status = ?');
    params.push(filters.status);
  }
  if (filters.tag) {
    where.push(
      'EXISTS (SELECT 1 FROM project_tags pt JOIN tags t ON t.id = pt.tag_id WHERE pt.project_id = p.id AND t.slug = ?)',
    );
    params.push(filters.tag);
  }
  if (filters.featured !== undefined) {
    where.push('p.is_featured = ?');
    params.push(filters.featured ? 1 : 0);
  }
  if (filters.ownerId !== undefined) {
    where.push('p.owner_id = ?');
    params.push(filters.ownerId);
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const orderSql = ORDER_BY[filters.sort];

  const countStmt = db
    .prepare(`SELECT COUNT(*) AS total FROM projects p JOIN categories c ON c.id = p.category_id ${whereSql}`)
    .bind(...params);
  const listStmt = db
    .prepare(`${PROJECT_SELECT} ${whereSql} ORDER BY ${orderSql} LIMIT ? OFFSET ?`)
    .bind(...params, filters.limit, filters.offset);

  const [countResult, listResult] = await Promise.all([
    countStmt.first<{ total: number }>(),
    listStmt.all<ProjectCardRow>(),
  ]);

  return {
    items: (listResult.results ?? []).map(mapProjectCard),
    total: Number(countResult?.total ?? 0),
  };
}

/** Minimal project row used for ownership / permission checks. */
export interface ProjectBriefRow {
  id: number;
  title: string;
  owner_id: number;
  category_id: number;
  status: ProjectStatus;
  team_size: number;
  seeking_members: number;
  is_featured: number;
}

export async function getProjectBrief(db: D1Database, id: number): Promise<ProjectBriefRow | null> {
  const row = await db
    .prepare('SELECT id, title, owner_id, category_id, status, team_size, seeking_members, is_featured FROM projects WHERE id = ?')
    .bind(id)
    .first<ProjectBriefRow>();
  return row ?? null;
}

export interface Viewer {
  id: number;
  role: Role;
}

export interface TagDto {
  id: number;
  name: string;
  slug: string;
}

export async function getProjectTags(db: D1Database, projectId: number): Promise<TagDto[]> {
  const result = await db
    .prepare(
      `SELECT t.id, t.name, t.slug FROM tags t
       JOIN project_tags pt ON pt.tag_id = t.id
       WHERE pt.project_id = ? ORDER BY t.name COLLATE NOCASE ASC`,
    )
    .bind(projectId)
    .all<TagDto>();
  return result.results ?? [];
}

export interface MilestoneRow {
  id: number;
  project_id: number;
  title: string;
  description: string;
  due_date: string | null;
  status: 'planned' | 'in_progress' | 'completed';
  created_by: number;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface MilestoneDto {
  id: number;
  projectId: number;
  title: string;
  description: string;
  dueDate: string | null;
  status: MilestoneRow['status'];
  createdBy: number;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  isOverdue: boolean;
}

export function mapMilestone(row: MilestoneRow, today: string = new Date().toISOString().slice(0, 10)): MilestoneDto {
  return {
    id: row.id,
    projectId: row.project_id,
    title: row.title,
    description: row.description,
    dueDate: row.due_date,
    status: row.status,
    createdBy: row.created_by,
    completedAt: row.completed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    isOverdue: Boolean(row.due_date && row.status !== 'completed' && row.due_date < today),
  };
}

export interface ProjectDetail extends ProjectCard {
  description: string;
  repoUrl: string | null;
  demoUrl: string | null;
  tags: TagDto[];
  members: Array<{
    id: number;
    userId: number;
    name: string;
    avatarUrl: string | null;
    major: string;
    roleTitle: string;
    joinedAt: string;
    isOwner: boolean;
  }>;
  milestones: MilestoneDto[];
  feedback: Array<{
    id: number;
    body: string;
    rating: number | null;
    createdAt: string;
    updatedAt: string;
    author: { id: number; name: string; avatarUrl: string | null; role: Role };
  }>;
  viewer: {
    isBookmarked: boolean;
    canManage: boolean;
    isMember: boolean;
    myRoleTitle: string | null;
    myRequest: { id: number; status: string; roleWanted: string; createdAt: string } | null;
  };
}

/** Compose the full project detail payload for a project id, optionally personalised for a viewer. */
export async function getProjectDetail(
  db: D1Database,
  projectId: number,
  viewer?: Viewer,
): Promise<ProjectDetail | null> {
  const row = await db.prepare(`${PROJECT_SELECT} WHERE p.id = ?`).bind(projectId).first<ProjectCardRow>();
  if (!row) return null;

  const tagsPromise = getProjectTags(db, projectId);
  const membersPromise = db
    .prepare(
      `SELECT pm.id, pm.user_id, pm.role_title, pm.joined_at, u.name, u.avatar_url, u.major
       FROM project_members pm JOIN users u ON u.id = pm.user_id
       WHERE pm.project_id = ?
       ORDER BY CASE WHEN pm.user_id = ? THEN 0 ELSE 1 END, pm.joined_at ASC, pm.id ASC`,
    )
    .bind(projectId, row.owner_id)
    .all<{ id: number; user_id: number; role_title: string; joined_at: string; name: string; avatar_url: string | null; major: string }>();
  const milestonesPromise = db
    .prepare(
      `SELECT * FROM milestones WHERE project_id = ?
       ORDER BY (due_date IS NULL), due_date ASC, id ASC`,
    )
    .bind(projectId)
    .all<MilestoneRow>();
  const feedbackPromise = db
    .prepare(
      `SELECT f.id, f.body, f.rating, f.created_at, f.updated_at,
              u.id AS author_id, u.name AS author_name, u.avatar_url AS author_avatar, u.role AS author_role
       FROM feedback f JOIN users u ON u.id = f.author_id
       WHERE f.project_id = ? ORDER BY f.created_at DESC, f.id DESC`,
    )
    .bind(projectId)
    .all<{
      id: number;
      body: string;
      rating: number | null;
      created_at: string;
      updated_at: string;
      author_id: number;
      author_name: string;
      author_avatar: string | null;
      author_role: Role;
    }>();

  const viewerPromise = viewer
    ? Promise.all([
        db.prepare('SELECT 1 AS ok FROM bookmarks WHERE project_id = ? AND user_id = ?').bind(projectId, viewer.id).first(),
        db
          .prepare('SELECT id, role_title FROM project_members WHERE project_id = ? AND user_id = ?')
          .bind(projectId, viewer.id)
          .first<{ id: number; role_title: string }>(),
        db
          .prepare(
            'SELECT id, status, role_wanted, created_at FROM join_requests WHERE project_id = ? AND applicant_id = ? ORDER BY id DESC LIMIT 1',
          )
          .bind(projectId, viewer.id)
          .first<{ id: number; status: string; role_wanted: string; created_at: string }>(),
      ])
    : Promise.resolve(null);

  const [tags, membersRes, milestonesRes, feedbackRes, viewerRes] = await Promise.all([
    tagsPromise,
    membersPromise,
    milestonesPromise,
    feedbackPromise,
    viewerPromise,
  ]);

  const today = new Date().toISOString().slice(0, 10);
  const membership = viewerRes ? viewerRes[1] : null;
  const request = viewerRes ? viewerRes[2] : null;

  return {
    ...mapProjectCard(row),
    description: row.description,
    repoUrl: row.repo_url,
    demoUrl: row.demo_url,
    tags,
    members: (membersRes.results ?? []).map((m) => ({
      id: m.id,
      userId: m.user_id,
      name: m.name,
      avatarUrl: m.avatar_url,
      major: m.major,
      roleTitle: m.role_title,
      joinedAt: m.joined_at,
      isOwner: m.user_id === row.owner_id,
    })),
    milestones: (milestonesRes.results ?? []).map((m) => mapMilestone(m, today)),
    feedback: (feedbackRes.results ?? []).map((f) => ({
      id: f.id,
      body: f.body,
      rating: f.rating,
      createdAt: f.created_at,
      updatedAt: f.updated_at,
      author: { id: f.author_id, name: f.author_name, avatarUrl: f.author_avatar, role: f.author_role },
    })),
    viewer: {
      isBookmarked: Boolean(viewerRes?.[0]),
      canManage: Boolean(viewer && (viewer.role === 'admin' || viewer.id === row.owner_id)),
      isMember: Boolean(membership),
      myRoleTitle: membership?.role_title ?? null,
      myRequest: request
        ? { id: request.id, status: request.status, roleWanted: request.role_wanted, createdAt: request.created_at }
        : null,
    },
  };
}

/**
 * Replace a project's tag set. Unknown tags are created on the fly with a
 * collision-free slug; existing tags are reused case-insensitively.
 */
export async function syncProjectTags(db: D1Database, projectId: number, tagNames: string[]): Promise<void> {
  await db.prepare('DELETE FROM project_tags WHERE project_id = ?').bind(projectId).run();
  for (const name of tagNames) {
    let tag: { id: number } | null = await db
      .prepare('SELECT id FROM tags WHERE name = ? COLLATE NOCASE')
      .bind(name)
      .first<{ id: number }>();
    if (!tag) {
      const slug = await uniqueSlug(db, 'tags', name);
      await db
        .prepare('INSERT INTO tags (name, slug) VALUES (?, ?) ON CONFLICT(name) DO NOTHING')
        .bind(name, slug)
        .run();
      tag = await db.prepare('SELECT id FROM tags WHERE name = ? COLLATE NOCASE').bind(name).first<{ id: number }>();
    }
    if (tag) {
      await db
        .prepare('INSERT OR IGNORE INTO project_tags (project_id, tag_id) VALUES (?, ?)')
        .bind(projectId, tag.id)
        .run();
    }
  }
}
