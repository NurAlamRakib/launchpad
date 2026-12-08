/*
 * LaunchPad — database schema (Cloudflare D1 / SQLite dialect)
 * ------------------------------------------------------------
 * 11 related tables, 3rd Normal Form (3NF), enforced foreign keys.
 * Apply with:
 *   npx wrangler d1 execute launchpad-db --local  --file=database/schema.sql
 *   npx wrangler d1 execute launchpad-db --remote --file=database/schema.sql
 *
 * NOTE: D1 enforces foreign keys by default. PRAGMA below keeps the
 * schema self-documenting for plain SQLite users; in D1 the pragma is a no-op.
 */
PRAGMA foreign_keys = ON;

-- Drop in dependency order so the script can be re-applied cleanly (local reset).
DROP TABLE IF EXISTS activity_logs;
DROP TABLE IF EXISTS bookmarks;
DROP TABLE IF EXISTS feedback;
DROP TABLE IF EXISTS milestones;
DROP TABLE IF EXISTS join_requests;
DROP TABLE IF EXISTS project_members;
DROP TABLE IF EXISTS project_tags;
DROP TABLE IF EXISTS tags;
DROP TABLE IF EXISTS projects;
DROP TABLE IF EXISTS categories;
DROP TABLE IF EXISTS users;

-- ---------------------------------------------------------------------------
-- 1. users — students and administrators
-- ---------------------------------------------------------------------------
CREATE TABLE users (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  name           TEXT    NOT NULL CHECK (length(name) BETWEEN 2 AND 60),
  email          TEXT    NOT NULL UNIQUE,
  password_hash  TEXT    NOT NULL,
  role           TEXT    NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'admin')),
  status         TEXT    NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  bio            TEXT    NOT NULL DEFAULT '' CHECK (length(bio) <= 400),
  major          TEXT    NOT NULL DEFAULT '' CHECK (length(major) <= 80),
  avatar_url     TEXT,
  token_version  INTEGER NOT NULL DEFAULT 0,
  created_at     TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at     TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX idx_users_role   ON users (role);
CREATE INDEX idx_users_status ON users (status);

-- ---------------------------------------------------------------------------
-- 2. categories — curated project domains (managed by administrators)
-- ---------------------------------------------------------------------------
CREATE TABLE categories (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT    NOT NULL UNIQUE CHECK (length(name) BETWEEN 2 AND 40),
  slug        TEXT    NOT NULL UNIQUE,
  description TEXT    NOT NULL DEFAULT '' CHECK (length(description) <= 240),
  color       TEXT    NOT NULL DEFAULT '#4F46E5' CHECK (length(color) = 7 AND substr(color, 1, 1) = '#'),
  created_at  TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- ---------------------------------------------------------------------------
-- 3. projects — student ventures / projects
-- ---------------------------------------------------------------------------
CREATE TABLE projects (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  title           TEXT    NOT NULL CHECK (length(title) BETWEEN 4 AND 90),
  summary         TEXT    NOT NULL CHECK (length(summary) BETWEEN 10 AND 220),
  description     TEXT    NOT NULL CHECK (length(description) BETWEEN 30 AND 6000),
  category_id     INTEGER NOT NULL,
  owner_id        INTEGER NOT NULL,
  status          TEXT    NOT NULL DEFAULT 'idea' CHECK (status IN ('idea', 'building', 'launched', 'archived')),
  team_size       INTEGER NOT NULL DEFAULT 6 CHECK (team_size BETWEEN 2 AND 20),
  seeking_members INTEGER NOT NULL DEFAULT 1 CHECK (seeking_members IN (0, 1)),
  repo_url        TEXT    CHECK (repo_url IS NULL OR length(repo_url) <= 300),
  demo_url        TEXT    CHECK (demo_url IS NULL OR length(demo_url) <= 300),
  is_featured     INTEGER NOT NULL DEFAULT 0 CHECK (is_featured IN (0, 1)),
  created_at      TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at      TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE RESTRICT ON UPDATE CASCADE,
  FOREIGN KEY (owner_id)    REFERENCES users (id)      ON DELETE CASCADE  ON UPDATE CASCADE
);

CREATE INDEX idx_projects_category ON projects (category_id);
CREATE INDEX idx_projects_owner    ON projects (owner_id);
CREATE INDEX idx_projects_status   ON projects (status);
CREATE INDEX idx_projects_featured ON projects (is_featured);
CREATE INDEX idx_projects_created  ON projects (created_at);

-- ---------------------------------------------------------------------------
-- 4. tags — normalized technology / topic labels
-- ---------------------------------------------------------------------------
CREATE TABLE tags (
  id   INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE CHECK (length(name) BETWEEN 1 AND 24),
  slug TEXT NOT NULL UNIQUE
);

-- ---------------------------------------------------------------------------
-- 5. project_tags — many-to-many between projects and tags
-- ---------------------------------------------------------------------------
CREATE TABLE project_tags (
  project_id INTEGER NOT NULL,
  tag_id     INTEGER NOT NULL,
  PRIMARY KEY (project_id, tag_id),
  FOREIGN KEY (project_id) REFERENCES projects (id) ON DELETE CASCADE,
  FOREIGN KEY (tag_id)     REFERENCES tags (id)     ON DELETE CASCADE
);

CREATE INDEX idx_project_tags_tag ON project_tags (tag_id);

-- ---------------------------------------------------------------------------
-- 6. project_members — team roster (owner is inserted as "Founder")
-- ---------------------------------------------------------------------------
CREATE TABLE project_members (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  user_id    INTEGER NOT NULL,
  role_title TEXT    NOT NULL DEFAULT 'Contributor' CHECK (length(role_title) BETWEEN 2 AND 40),
  joined_at  TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (project_id, user_id),
  FOREIGN KEY (project_id) REFERENCES projects (id) ON DELETE CASCADE,
  FOREIGN KEY (user_id)    REFERENCES users (id)    ON DELETE CASCADE
);

CREATE INDEX idx_members_user ON project_members (user_id);

-- ---------------------------------------------------------------------------
-- 7. join_requests — applications to join a project team
-- ---------------------------------------------------------------------------
CREATE TABLE join_requests (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id   INTEGER NOT NULL,
  applicant_id INTEGER NOT NULL,
  role_wanted  TEXT    NOT NULL CHECK (length(role_wanted) BETWEEN 2 AND 40),
  message      TEXT    NOT NULL CHECK (length(message) BETWEEN 10 AND 600),
  status       TEXT    NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected', 'withdrawn')),
  reviewed_by  INTEGER,
  reviewed_at  TEXT,
  created_at   TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at   TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (project_id)   REFERENCES projects (id) ON DELETE CASCADE,
  FOREIGN KEY (applicant_id) REFERENCES users (id)    ON DELETE CASCADE,
  FOREIGN KEY (reviewed_by)  REFERENCES users (id)    ON DELETE SET NULL
);

CREATE INDEX idx_requests_project   ON join_requests (project_id, status);
CREATE INDEX idx_requests_applicant ON join_requests (applicant_id, created_at);
-- A student can have at most one open (pending) request per project.
CREATE UNIQUE INDEX idx_requests_one_pending ON join_requests (project_id, applicant_id) WHERE status = 'pending';

-- ---------------------------------------------------------------------------
-- 8. milestones — delivery plan of a project
-- ---------------------------------------------------------------------------
CREATE TABLE milestones (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id   INTEGER NOT NULL,
  title        TEXT    NOT NULL CHECK (length(title) BETWEEN 3 AND 100),
  description  TEXT    NOT NULL DEFAULT '' CHECK (length(description) <= 600),
  due_date     TEXT    CHECK (due_date IS NULL OR (length(due_date) = 10 AND substr(due_date, 5, 1) = '-' AND substr(due_date, 8, 1) = '-')),
  status       TEXT    NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'in_progress', 'completed')),
  created_by   INTEGER NOT NULL,
  completed_at TEXT,
  created_at   TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at   TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (project_id) REFERENCES projects (id) ON DELETE CASCADE,
  FOREIGN KEY (created_by) REFERENCES users (id)    ON DELETE CASCADE
);

CREATE INDEX idx_milestones_project ON milestones (project_id, due_date);
CREATE INDEX idx_milestones_status  ON milestones (status);

-- ---------------------------------------------------------------------------
-- 9. feedback — reviews and ratings left by the community
-- ---------------------------------------------------------------------------
CREATE TABLE feedback (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  author_id  INTEGER NOT NULL,
  body       TEXT    NOT NULL CHECK (length(body) BETWEEN 5 AND 1000),
  rating     INTEGER CHECK (rating IS NULL OR rating BETWEEN 1 AND 5),
  created_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (project_id) REFERENCES projects (id) ON DELETE CASCADE,
  FOREIGN KEY (author_id)  REFERENCES users (id)    ON DELETE CASCADE
);

CREATE INDEX idx_feedback_project ON feedback (project_id, created_at);
CREATE INDEX idx_feedback_author  ON feedback (author_id);

-- ---------------------------------------------------------------------------
-- 10. bookmarks — saved projects per user
-- ---------------------------------------------------------------------------
CREATE TABLE bookmarks (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  user_id    INTEGER NOT NULL,
  created_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (project_id, user_id),
  FOREIGN KEY (project_id) REFERENCES projects (id) ON DELETE CASCADE,
  FOREIGN KEY (user_id)    REFERENCES users (id)    ON DELETE CASCADE
);

CREATE INDEX idx_bookmarks_user ON bookmarks (user_id, created_at);

-- ---------------------------------------------------------------------------
-- 11. activity_logs — audit trail shown in the admin console
-- ---------------------------------------------------------------------------
CREATE TABLE activity_logs (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     INTEGER,
  action      TEXT    NOT NULL,
  entity_type TEXT    NOT NULL,
  entity_id   INTEGER,
  summary     TEXT    NOT NULL DEFAULT '',
  created_at  TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL
);

CREATE INDEX idx_activity_created ON activity_logs (created_at);
CREATE INDEX idx_activity_user    ON activity_logs (user_id);
