/**
 * Shared domain types for the LaunchPad API.
 */

export type Role = 'student' | 'admin';
export type UserStatus = 'active' | 'suspended';
export type ProjectStatus = 'idea' | 'building' | 'launched' | 'archived';
export type MilestoneStatus = 'planned' | 'in_progress' | 'completed';
export type RequestStatus = 'pending' | 'accepted' | 'rejected' | 'withdrawn';

export const ROLES: readonly Role[] = ['student', 'admin'];
export const USER_STATUSES: readonly UserStatus[] = ['active', 'suspended'];
export const PROJECT_STATUSES: readonly ProjectStatus[] = ['idea', 'building', 'launched', 'archived'];
export const PROJECT_STATUSES_FOR_CREATE: readonly ProjectStatus[] = ['idea', 'building', 'launched'];
export const MILESTONE_STATUSES: readonly MilestoneStatus[] = ['planned', 'in_progress', 'completed'];
export const PROJECT_SORTS = ['newest', 'oldest', 'popular', 'title'] as const;
export type ProjectSort = (typeof PROJECT_SORTS)[number];

/** Cloudflare bindings available to every Pages Function / Worker request. */
export interface Env {
  DB: D1Database;
  JWT_SECRET: string;
  ENVIRONMENT?: string;
  MAX_UPLOAD_BYTES?: string;
}

/** Authenticated principal attached to the request context by the auth middleware. */
export interface AuthUser {
  id: number;
  email: string;
  name: string;
  role: Role;
  tokenVersion: number;
}

/** Hono environment: bindings + request-scoped variables. */
export interface AppEnv {
  Bindings: Env;
  Variables: {
    user?: AuthUser;
  };
}

export interface UserRow {
  id: number;
  name: string;
  email: string;
  password_hash: string;
  role: Role;
  status: UserStatus;
  bio: string;
  major: string;
  avatar_url: string | null;
  token_version: number;
  created_at: string;
  updated_at: string;
}

export interface PublicUser {
  id: number;
  name: string;
  email: string;
  role: Role;
  status: UserStatus;
  bio: string;
  major: string;
  avatarUrl: string | null;
  createdAt: string;
}

/** Strip secrets (password hash, token version) before returning a user over the API. */
export function toPublicUser(row: UserRow): PublicUser {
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
  };
}
