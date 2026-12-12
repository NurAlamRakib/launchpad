import { slugify } from '../lib/validate';

/** Append an audit entry. Failures are logged but never break the main request. */
export async function logActivity(
  db: D1Database,
  userId: number | null,
  action: string,
  entityType: string,
  entityId: number | null,
  summary: string,
): Promise<void> {
  try {
    await db
      .prepare('INSERT INTO activity_logs (user_id, action, entity_type, entity_id, summary) VALUES (?, ?, ?, ?, ?)')
      .bind(userId, action, entityType, entityId, summary.slice(0, 240))
      .run();
  } catch (error) {
    console.error('Failed to write activity log', error);
  }
}

/**
 * Generate a collision-free slug for a lookup table (internal whitelist only).
 * Example: "Web & Mobile" -> "web-mobile", then "web-mobile-2" if taken.
 */
export async function uniqueSlug(db: D1Database, table: 'tags' | 'categories', base: string): Promise<string> {
  const root = slugify(base);
  let candidate = root;
  let counter = 1;
  // The loop is bounded in practice; each table has a unique index on slug.
  while (counter < 500) {
    const existing = await db.prepare(`SELECT id FROM ${table} WHERE slug = ?`).bind(candidate).first();
    if (!existing) return candidate;
    counter += 1;
    candidate = `${root}-${counter}`;
  }
  return `${root}-${Date.now()}`;
}
