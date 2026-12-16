import { badRequest, ErrorCode } from './errors';

/**
 * Small, dependency-free validation helpers shared by routes and unit tests.
 * Every helper throws an ApiError(400, 40001) with a human-friendly message.
 */

export interface StringRule {
  min?: number;
  max?: number;
  label?: string;
}

const EMAIL_RE = /^[^\s@]+@([^\s@.]+\.)+[^\s@.]{2,}$/;
const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;
const DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function labelOf(field: string, rule?: StringRule): string {
  return rule?.label ?? field;
}

/** Required, trimmed, length-bounded string. */
export function requireString(value: unknown, field: string, rule: StringRule = {}): string {
  const label = labelOf(field, rule);
  if (typeof value !== 'string') throw badRequest(`${label} is required.`);
  const trimmed = value.trim();
  if (trimmed.length === 0) throw badRequest(`${label} is required.`);
  if (rule.min !== undefined && trimmed.length < rule.min) {
    throw badRequest(`${label} must be at least ${rule.min} characters.`);
  }
  if (rule.max !== undefined && trimmed.length > rule.max) {
    throw badRequest(`${label} must be at most ${rule.max} characters.`);
  }
  return trimmed;
}

/**
 * Optional text field for updates.
 * `undefined` => leave unchanged; `null` or `""` => empty string.
 */
export function optionalText(value: unknown, field: string, rule: StringRule = {}): string | undefined {
  if (value === undefined) return undefined;
  if (value === null) return '';
  const label = labelOf(field, rule);
  if (typeof value !== 'string') throw badRequest(`${label} must be a string.`);
  const trimmed = value.trim();
  if (rule.max !== undefined && trimmed.length > rule.max) {
    throw badRequest(`${label} must be at most ${rule.max} characters.`);
  }
  if (rule.min !== undefined && trimmed.length < rule.min) {
    throw badRequest(`${label} must be at least ${rule.min} characters.`);
  }
  return trimmed;
}

/** Require a syntactically valid e-mail address, normalised to lower case. */
export function requireEmail(value: unknown, field = 'Email'): string {
  if (typeof value !== 'string') throw badRequest(`${field} is required.`);
  const email = value.trim().toLowerCase();
  if (email.length === 0) throw badRequest(`${field} is required.`);
  if (email.length > 120 || !EMAIL_RE.test(email)) throw badRequest('Please enter a valid email address.');
  return email;
}

export interface PasswordRule {
  minLength?: number;
  maxLength?: number;
}

/**
 * Password policy: 8-128 characters, at least one letter and one number.
 * Returns the raw password (spaces are preserved, never trimmed).
 */
export function validatePassword(value: unknown, rule: PasswordRule = {}): string {
  const minLength = rule.minLength ?? 8;
  const maxLength = rule.maxLength ?? 128;
  if (typeof value !== 'string' || value.length === 0) throw badRequest('Password is required.');
  if (value.length < minLength) throw badRequest(`Password must be at least ${minLength} characters long.`);
  if (value.length > maxLength) throw badRequest(`Password must be at most ${maxLength} characters long.`);
  if (!/[A-Za-z]/.test(value) || !/\d/.test(value)) {
    throw badRequest('Password must include at least one letter and one number.');
  }
  return value;
}

/** Strict integer check with inclusive bounds. */
export function requireInt(value: unknown, field: string, opts: { min?: number; max?: number } = {}): number {
  const label = field.charAt(0).toUpperCase() + field.slice(1);
  if (typeof value !== 'number' || !Number.isInteger(value)) throw badRequest(`${label} must be an integer.`);
  if (opts.min !== undefined && value < opts.min) throw badRequest(`${label} must be at least ${opts.min}.`);
  if (opts.max !== undefined && value > opts.max) throw badRequest(`${label} must be at most ${opts.max}.`);
  return value;
}

export function requireBoolean(value: unknown, field: string): boolean {
  if (typeof value !== 'boolean') throw badRequest(`${field} must be true or false.`);
  return value;
}

export function optionalBoolean(value: unknown, field: string): boolean | undefined {
  if (value === undefined) return undefined;
  return requireBoolean(value, field);
}

/** Accepts only http(s) URLs. Empty string / null clears the value. */
export function optionalHttpUrl(value: unknown, field: string): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== 'string') throw badRequest(`${field} must be a URL string.`);
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  if (trimmed.length > 300) throw badRequest(`${field} must be at most 300 characters.`);
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw badRequest(`${field} must be a valid URL starting with http:// or https://.`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw badRequest(`${field} must start with http:// or https://.`);
  }
  return trimmed;
}

/** Validate a value against a whitelist of allowed string literals. */
export function assertOneOf<T extends string>(value: unknown, allowed: readonly T[], field: string): T {
  if (typeof value !== 'string' || !(allowed as readonly string[]).includes(value)) {
    throw badRequest(`${field} must be one of: ${allowed.join(', ')}.`);
  }
  return value as T;
}

/** Parse a positive integer route parameter such as :id. */
export function parseIdParam(raw: string | undefined, field = 'id'): number {
  if (!raw || !/^\d+$/.test(raw)) throw badRequest(`Invalid ${field} parameter.`);
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < 1) throw badRequest(`Invalid ${field} parameter.`);
  return value;
}

export interface Pagination {
  page: number;
  limit: number;
  offset: number;
}

/** Parse ?page & ?limit, clamping the page size to [1, maxLimit]. */
export function parsePagination(
  query: Record<string, string | undefined>,
  opts: { defaultLimit?: number; maxLimit?: number } = {},
): Pagination {
  const defaultLimit = opts.defaultLimit ?? 10;
  const maxLimit = opts.maxLimit ?? 50;
  const pageRaw = query.page;
  const limitRaw = query.limit;
  let page = 1;
  let limit = defaultLimit;
  if (pageRaw !== undefined && pageRaw !== '') {
    if (!/^\d+$/.test(pageRaw) || Number(pageRaw) < 1 || Number(pageRaw) > 100000) {
      throw badRequest('page must be a positive integer.');
    }
    page = Number(pageRaw);
  }
  if (limitRaw !== undefined && limitRaw !== '') {
    if (!/^\d+$/.test(limitRaw) || Number(limitRaw) < 1) throw badRequest('limit must be a positive integer.');
    limit = Math.min(Number(limitRaw), maxLimit);
  }
  return { page, limit, offset: (page - 1) * limit };
}

export function buildMeta(page: number, limit: number, total: number) {
  return { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) };
}

/** Escape LIKE wildcards so user input is matched literally (use with ESCAPE '\'). */
export function escapeLike(input: string): string {
  return input.replace(/[\\%_]/g, '\\$&');
}

/** URL-friendly slug: lower-case, ASCII letters/digits, single hyphens. */
export function slugify(input: string): string {
  const slug = input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '');
  return slug.length > 0 ? slug : 'item';
}

/** Normalise up to 8 tag names: trimmed, case-insensitively de-duplicated. */
export function normalizeTags(value: unknown, maxCount = 8, maxLength = 24): string[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw badRequest('tags must be an array of strings.');
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of value) {
    if (typeof raw !== 'string') throw badRequest('Each tag must be a string.');
    const tag = raw.trim().replace(/\s+/g, ' ');
    if (tag.length === 0) continue;
    if (tag.length > maxLength) throw badRequest(`Each tag must be at most ${maxLength} characters.`);
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(tag);
  }
  if (result.length > maxCount) throw badRequest(`A project can have at most ${maxCount} tags.`);
  return result;
}

/** Validate a #RRGGBB colour string. */
export function requireHexColor(value: unknown, field = 'color'): string {
  if (typeof value !== 'string' || !HEX_COLOR_RE.test(value.trim())) {
    throw badRequest(`${field} must be a hex color such as #4F46E5.`);
  }
  return value.trim().toUpperCase();
}

/** True when value is a real calendar date formatted YYYY-MM-DD. */
export function isValidDateOnly(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const match = DATE_ONLY_RE.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function optionalDateOnly(value: unknown, field: string): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  if (!isValidDateOnly(value)) throw badRequest(`${field} must be a valid date in YYYY-MM-DD format.`);
  return value;
}

export function requireDateOnly(value: unknown, field: string): string {
  if (!isValidDateOnly(value)) throw badRequest(`${field} must be a valid date in YYYY-MM-DD format.`);
  return value;
}

export type ImageMime = 'image/png' | 'image/jpeg' | 'image/webp';

/** Detect an image type from magic bytes; returns null for anything else. */
export function detectImageMime(bytes: Uint8Array): ImageMime | null {
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return 'image/png';
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  return null;
}

/** Milestone progress as a rounded percentage (0 when there are no milestones). */
export function calculateProgress(completed: number, total: number): number {
  if (!Number.isFinite(total) || total <= 0) return 0;
  const done = Math.max(0, Math.min(completed, total));
  return Math.round((done / total) * 100);
}

/** RFC 4180-style CSV serialisation for the admin export. */
export function toCsv(rows: Array<Record<string, unknown>>, columns: string[]): string {
  const escapeCell = (value: unknown): string => {
    if (value === null || value === undefined) return '';
    const text = String(value);
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const header = columns.map(escapeCell).join(',');
  const lines = rows.map((row) => columns.map((col) => escapeCell(row[col])).join(','));
  return [header, ...lines].join('\r\n');
}

/** Parse a JSON body and guarantee it is a plain object. */
export async function readJsonObject(request: { json: () => Promise<unknown> }): Promise<Record<string, unknown>> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw badRequest('Request body must be valid JSON.', ErrorCode.BAD_REQUEST);
  }
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    throw badRequest('Request body must be a JSON object.', ErrorCode.BAD_REQUEST);
  }
  return body as Record<string, unknown>;
}
