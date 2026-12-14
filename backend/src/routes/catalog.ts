import { Hono } from 'hono';
import type { AppEnv } from '../types';
import {
  optionalText,
  parseIdParam,
  readJsonObject,
  requireHexColor,
  requireString,
} from '../lib/validate';
import { conflict, notFound } from '../lib/errors';
import { currentUser, requireAdmin, requireAuth } from '../middleware/auth';
import { created, noContent, success } from '../lib/response';
import { logActivity, uniqueSlug } from '../services/activity';

/** /api/categories, /api/tags and /api/stats — curated catalogue metadata. */
export const catalogRoutes = new Hono<AppEnv>();

interface CategoryRow {
  id: number;
  name: string;
  slug: string;
  description: string;
  color: string;
  created_at: string;
  project_count: number;
}

const CATEGORY_SELECT = `
SELECT c.id, c.name, c.slug, c.description, c.color, c.created_at,
       (SELECT COUNT(*) FROM projects p WHERE p.category_id = c.id) AS project_count
FROM categories c
`;

function mapCategory(row: CategoryRow) {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    color: row.color,
    projectCount: Number(row.project_count ?? 0),
    createdAt: row.created_at,
  };
}

async function loadCategory(db: D1Database, id: number): Promise<CategoryRow | null> {
  return (await db.prepare(`${CATEGORY_SELECT} WHERE c.id = ?`).bind(id).first<CategoryRow>()) ?? null;
}

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------
catalogRoutes.get('/categories', async (c) => {
  const result = await c.env.DB.prepare(`${CATEGORY_SELECT} ORDER BY c.name COLLATE NOCASE ASC`).all<CategoryRow>();
  return success(c, (result.results ?? []).map(mapCategory));
});

catalogRoutes.post('/categories', requireAuth, requireAdmin, async (c) => {
  const user = currentUser(c);
  const body = await readJsonObject(c.req);
  const name = requireString(body.name, 'Category name', { min: 2, max: 40 });
  const description = optionalText(body.description, 'Description', { max: 240 }) ?? '';
  const color = body.color === undefined || body.color === '' ? '#4F46E5' : requireHexColor(body.color, 'color');

  const duplicate = await c.env.DB.prepare('SELECT id FROM categories WHERE name = ? COLLATE NOCASE').bind(name).first();
  if (duplicate) throw conflict('A category with this name already exists.');

  const slug = await uniqueSlug(c.env.DB, 'categories', name);
  const result = await c.env.DB.prepare('INSERT INTO categories (name, slug, description, color) VALUES (?, ?, ?, ?)')
    .bind(name, slug, description, color)
    .run();
  const id = Number(result.meta.last_row_id);

  await logActivity(c.env.DB, user.id, 'category.created', 'category', id, `Created category "${name}"`);
  return created(c, mapCategory((await loadCategory(c.env.DB, id)) as CategoryRow), 'Category created.');
});

catalogRoutes.put('/categories/:id', requireAuth, requireAdmin, async (c) => {
  const user = currentUser(c);
  const id = parseIdParam(c.req.param('id'));
  const existing = await loadCategory(c.env.DB, id);
  if (!existing) throw notFound('Category not found.');

  const body = await readJsonObject(c.req);
  const name = requireString(body.name, 'Category name', { min: 2, max: 40 });
  const description = optionalText(body.description, 'Description', { max: 240 }) ?? existing.description;
  const color = body.color === undefined || body.color === '' ? existing.color : requireHexColor(body.color, 'color');

  const duplicate = await c.env.DB.prepare('SELECT id FROM categories WHERE name = ? COLLATE NOCASE AND id != ?')
    .bind(name, id)
    .first();
  if (duplicate) throw conflict('A category with this name already exists.');

  // Slugs are stable identifiers: they are generated once at creation time.
  await c.env.DB.prepare('UPDATE categories SET name = ?, description = ?, color = ? WHERE id = ?')
    .bind(name, description, color, id)
    .run();
  await logActivity(c.env.DB, user.id, 'category.updated', 'category', id, `Updated category "${name}"`);
  return success(c, mapCategory((await loadCategory(c.env.DB, id)) as CategoryRow), 'Category updated.');
});

catalogRoutes.delete('/categories/:id', requireAuth, requireAdmin, async (c) => {
  const user = currentUser(c);
  const id = parseIdParam(c.req.param('id'));
  const existing = await loadCategory(c.env.DB, id);
  if (!existing) throw notFound('Category not found.');

  const count = Number(existing.project_count ?? 0);
  if (count > 0) {
    throw conflict(
      `Cannot delete "${existing.name}" because ${count} project${count === 1 ? '' : 's'} still use${count === 1 ? 's' : ''} it. Reassign or delete those projects first.`,
    );
  }

  await c.env.DB.prepare('DELETE FROM categories WHERE id = ?').bind(id).run();
  await logActivity(c.env.DB, user.id, 'category.deleted', 'category', id, `Deleted category "${existing.name}"`);
  return noContent(c);
});

// ---------------------------------------------------------------------------
// Tags
// ---------------------------------------------------------------------------
catalogRoutes.get('/tags', async (c) => {
  const result = await c.env.DB.prepare(
    `SELECT t.id, t.name, t.slug, COUNT(pt.project_id) AS usage_count
     FROM tags t LEFT JOIN project_tags pt ON pt.tag_id = t.id
     GROUP BY t.id
     ORDER BY usage_count DESC, t.name COLLATE NOCASE ASC`,
  ).all<{ id: number; name: string; slug: string; usage_count: number }>();
  return success(
    c,
    (result.results ?? []).map((row) => ({ id: row.id, name: row.name, slug: row.slug, usageCount: Number(row.usage_count ?? 0) })),
  );
});

// ---------------------------------------------------------------------------
// Public platform statistics for the landing page
// ---------------------------------------------------------------------------
catalogRoutes.get('/stats/overview', async (c) => {
  const row = await c.env.DB.prepare(
    `SELECT
       (SELECT COUNT(*) FROM projects) AS projects,
       (SELECT COUNT(*) FROM users WHERE role = 'student') AS students,
       (SELECT COUNT(*) FROM categories) AS categories,
       (SELECT COUNT(*) FROM projects WHERE status = 'launched') AS launched,
       (SELECT COUNT(*) FROM project_members) AS collaborators,
       (SELECT COUNT(*) FROM milestones WHERE status = 'completed') AS milestones_completed,
       (SELECT COUNT(*) FROM feedback) AS feedback`,
  ).first<{
    projects: number;
    students: number;
    categories: number;
    launched: number;
    collaborators: number;
    milestones_completed: number;
    feedback: number;
  }>();

  return success(c, {
    projects: Number(row?.projects ?? 0),
    students: Number(row?.students ?? 0),
    categories: Number(row?.categories ?? 0),
    launched: Number(row?.launched ?? 0),
    collaborators: Number(row?.collaborators ?? 0),
    milestonesCompleted: Number(row?.milestones_completed ?? 0),
    feedback: Number(row?.feedback ?? 0),
  });
});
