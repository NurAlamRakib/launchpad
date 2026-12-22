# LaunchPad — Student Startup & Project Incubator

> **From campus idea to launched venture.** LaunchPad is a full-stack web platform where university students publish project ventures, find collaborators, plan milestones, collect feedback and launch — while administrators curate the catalogue and keep the community healthy.

<p>
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white" />
  <img alt="React" src="https://img.shields.io/badge/React-18.3-61DAFB?logo=react&logoColor=black" />
  <img alt="Cloudflare Pages" src="https://img.shields.io/badge/Cloudflare-Pages-F38020?logo=cloudflare&logoColor=white" />
  <img alt="Cloudflare D1" src="https://img.shields.io/badge/Cloudflare-D1%20(SQLite)-F38020?logo=cloudflare&logoColor=white" />
  <img alt="Tests" src="https://img.shields.io/badge/tests-142%20passing-10B981" />
  <img alt="License" src="https://img.shields.io/badge/license-MIT-4F46E5" />
</p>

**Course:** Software Project Training (CST 2026) · **Group:** Group 14 · **Topic:** T-21 (self-proposed)
**Repository:** <https://github.com/NurAlamRakib/launchpad>
**Live site:** <https://launchpad-7xg.pages.dev> — deployed on Cloudflare Pages with Pages Functions and a production D1 database
**Admin demo:** <https://launchpad-7xg.pages.dev/login> (`admin@launchpad.app` / `Admin@12345`)

| Team member | Student ID | GitHub |
| --- | --- | --- |
| Rakib Nur Alam (Team Lead) | 202353080150 | [@NurAlamRakib](https://github.com/NurAlamRakib) |
| Md Nahidul Islam | 202353080159 | [@developits](https://github.com/developits) |
| Jafor Abdullah Bin | 202353080179 | [@abdullahbinjafor](https://github.com/abdullahbinjafor) |
| T M Fahim Faisal | 202353080162 | [@tmffahim](https://github.com/tmffahim) |

---

## 1. Overview

Student founders usually juggle scattered group chats, spreadsheets and lost form submissions. LaunchPad replaces that chaos with one focused workspace:

- **Publish** a project venture with a category, summary, description, tech tags and links.
- **Build a team** — students apply with a role and a message; owners accept or reject in one click.
- **Plan milestones** — dated deliverables with statuses; project progress is calculated automatically.
- **Collect feedback** — rated reviews from the community build evidence for the incubator.
- **Moderate & measure** — administrators manage users, categories and featured projects, follow platform analytics and export data as CSV.

**Topic choice:** The 20 offered topics were intentionally not used. LaunchPad (self-proposed, topic code **T-21**) was chosen because it directly supports student founders and because it is a natural fit for an edge-native stack (TypeScript on every layer, Cloudflare Pages for the SPA, Cloudflare Pages Functions for the API and Cloudflare D1 for relational data) — skills that are immediately useful for future software engineering work.

### Screenshots

| Landing page | Explore catalogue |
| --- | --- |
| ![Landing page](docs/screenshots/01-home.png) | ![Explore](docs/screenshots/03-explore.png) |
| **Project detail** | **Admin analytics** |
| ![Project detail](docs/screenshots/05-project-detail.png) | ![Admin overview](docs/screenshots/09-admin-overview.png) |

More screenshots (login, dashboard, project form, profile, admin tables, mobile) are in [`docs/screenshots/`](docs/screenshots).

---

## 2. Feature List

### Student (role: `student`)
- Email + password registration and login with JWT session (7-day HS256 token)
- Profile management: display name, major, bio, avatar upload (PNG / JPEG / WebP, ≤ 512 KB, stored as validated data URL)
- Secure password change (salted PBKDF2 hashing, revokes all sessions)
- Create, edit and delete own projects with category, status, team size, tags, repository and demo links
- Search (`q`), filter (category, status, tag, featured) and sort projects; paginated catalogue
- Apply to join teams with a role and message; withdraw pending applications; re-apply after a decision
- Owner inbox: review join requests (accept = transactional add to team; reject), edit team roles, remove members
- Team members can move milestones (`planned → in_progress → completed`) and leave the team themselves
- Milestone CRUD for project owners (title, description, due date, status)
- Rated community feedback with edit/delete for authors
- Bookmarks / saved projects
- Personal dashboard: my projects, my applications, saved projects, milestone totals

### Administrator (role: `admin`)
- Analytics dashboard: users, projects, launches, pending requests, reviews, completed milestones
- Charts: projects per category (bar), projects per status (donut), top bookmarked projects, recent activity audit trail
- User management: search, filter by role/status, promote/demote, suspend/reactivate (immediately revokes sessions)
- Project moderation: search/filter, feature/unfeature (shown on landing page), delete any project
- Category management: create, rename, recolour, delete (blocked while projects still use the category)
- CSV export of all projects (`GET /api/admin/export/projects.csv`)
- Audit log of key actions

### Roles & permissions (RBAC)

| Capability | Guest | Student | Admin |
| --- | :-: | :-: | :-: |
| Browse, search and view public projects | ✅ | ✅ | ✅ |
| Bookmark projects, apply to join | — | ✅ | ✅ |
| Publish / edit / delete own project | — | ✅ (own) | ✅ (any) |
| Review join requests, manage team roster | — | ✅ (own project) | ✅ (any project) |
| Update milestone status | — | ✅ (owner / member) | ✅ |
| Create / edit / delete milestones | — | ✅ (own project) | ✅ (any project) |
| Submit feedback | — | ✅ (not own project) | ✅ (not own project) |
| Edit / delete feedback | — | ✅ (own only) | ✅ (any) |
| Feature projects, manage users & categories | — | — | ✅ |
| Admin analytics, audit log, CSV export | — | — | ✅ |

Guests (unauthenticated visitors) are a third actor in the use case model. Signed-in access is enforced by `requireAuth` (401) and `requireAdmin` (403).

### Advanced features (bonus criteria)
- **Charts & analytics** — Recharts bar/donut visualisations of live D1 data
- **File upload** — avatar upload with MIME magic-byte validation and size limit
- **Mobile-responsive UI** — breakpoints from 1440 px down to 390 px, drawer navigation, responsive admin tables
- **CSV export** — RFC 4180 compliant with BOM for Excel
- **Cloud deployment ready** — Cloudflare Pages + Pages Functions + D1 + GitHub Actions workflow

---

## 3. Tech Stack

| Layer | Technology | Notes |
| --- | --- | --- |
| Frontend | **React 18.3 + TypeScript 5.9 + Vite 6** | SPA, strict TypeScript, route-level code-splitting-friendly structure |
| UI library | **Ant Design 5** + `@ant-design/icons` | Custom theme tokens, Plus Jakarta Sans bundled via `@fontsource` |
| Routing | React Router 6 | Public shell, protected routes, nested admin console |
| HTTP client | **Axios** | Base URL `/api`, request interceptor adds `Bearer` JWT, response interceptor handles 401 |
| Charts | Recharts 2 | Admin analytics |
| Backend | **TypeScript on Cloudflare Pages Functions** (`functions/api/[[route]].ts`) | Hono 4 router runs on the Workers runtime |
| Database | **Cloudflare D1** (SQLite-compatible) | 11 tables, 3NF, foreign keys, CHECK constraints, indexes |
| Auth | **JWT (HS256, hono/jwt)** + **PBKDF2-HMAC-SHA256** via Web Crypto | 100,000 iterations, 16-byte random salt per password |
| Testing | **Vitest 3** (unit + API integration), **Playwright 1.66** (E2E) | 30 unit + 92 API + 20 E2E = **142 automated tests** |
| Tooling | Wrangler 4, tsx, TypeScript strict mode, GitHub Actions | CI runs all checks; deploy workflow for Pages |

> **Why PBKDF2 instead of bcrypt?** The Cloudflare Workers runtime has no native bcrypt and pure-JS bcrypt exceeds the Workers CPU budget. PBKDF2-HMAC-SHA256 with 100,000 iterations (the Web Crypto maximum on Workers) and a unique salt is the OWASP/NIST-recommended, runtime-native salted slow hash — the secure equivalent of bcrypt. Passwords are never stored or logged in plaintext. See `backend/src/lib/password.ts`.

---

## 4. Architecture

```mermaid
flowchart LR
    subgraph Client["Presentation tier — Cloudflare Pages CDN"]
        SPA["React 18 + TypeScript SPA<br/>Ant Design 5 · React Router · Axios"]
    end
    subgraph Edge["Business logic tier — Pages Functions (Workers runtime)"]
        API["Hono REST API<br/>Auth · RBAC · Validation · Services"]
    end
    subgraph Data["Data tier — Cloudflare D1"]
        DB[("SQLite-compatible relational DB<br/>11 tables · FKs · indexes")]
    end
    SPA -- "HTTPS · REST/JSON · Bearer JWT" --> API
    API -- "Prepared SQL bindings" --> DB
```

- **Three-tier separation:** static React SPA (no server-side templates) ↔ REST/JSON API ↔ relational database.
- **Request flow:** Axios → Pages Function (`/api/*`) → Hono middleware (security headers, CORS, auth/RBAC) → route handler (validation) → service / prepared D1 statement → unified JSON envelope.
- **Unified response envelope:** success `{ "code": 0, "message": "OK", "data": …, "meta"?: … }`; errors `{ "code": 40401, "message": "Project not found.", "data": null }` with matching HTTP status.
- **Stateless auth:** JWT payload `{ sub, email, role, name, ver, iat, exp }`. `users.token_version` is compared on every request, so logout, password change, role change and suspension revoke existing tokens immediately.
- **Project structure:**

```text
launchpad/
├─ frontend/                  # React + TypeScript + Vite SPA (presentation tier)
│  ├─ public/                 # favicon, _redirects (SPA fallback), _headers, robots.txt
│  └─ src/
│     ├─ api/                 # Axios client, interceptors, typed endpoint functions
│     ├─ components/          # layouts, cards, route guards, project panels
│     ├─ context/             # AuthContext (session bootstrap, login/logout)
│     ├─ pages/               # Home, Explore, Detail, Form, Dashboard, Profile, Admin…
│     ├─ styles/global.css    # design system & responsive styles
│     ├─ types/               # shared TypeScript interfaces
│     └─ utils/format.ts      # status metadata, formatting helpers
├─ backend/                   # TypeScript backend source (business logic tier)
│  ├─ src/
│  │  ├─ lib/                 # errors, response, validation, password, jwt
│  │  ├─ middleware/          # auth (JWT/RBAC), error handler, security headers
│  │  ├─ routes/              # auth, users, projects, requests, milestones, feedback, catalog, admin
│  │  ├─ services/            # project queries/composition, activity log, slugs
│  │  ├─ app.ts               # Hono app factory (mounted at /api)
│  │  └─ types.ts             # domain types & public-user mapper
│  └─ tests/unit/             # Vitest unit tests (30)
├─ functions/api/[[route]].ts # Cloudflare Pages Functions catch-all → Hono app
├─ database/
│  ├─ schema.sql              # DDL: 11 tables, FKs, CHECKs, indexes
│  └─ seed.sql                # demo dataset (generated by scripts/generate-seed.ts)
├─ scripts/generate-seed.ts   # seed generator with real PBKDF2 hashes
├─ tests/
│  ├─ integration/api.test.ts # 92 API integration tests (Vitest + fetch)
│  └─ e2e/                    # Playwright config, global setup, 20 E2E tests
├─ docs/                      # screenshots & diagrams used in README/reports
├─ wrangler.toml              # Pages + D1 binding configuration
├─ package.json               # root tooling (wrangler, vitest, playwright…)
└─ .github/workflows/         # ci.yml + deploy.yml
```

---

## 5. Database Design (D1 / SQLite)

**11 related tables, 3NF, foreign keys enforced** (see [`database/schema.sql`](database/schema.sql)):

| # | Table | Purpose | Key relationships |
| --- | --- | --- | --- |
| 1 | `users` | Students & administrators | — |
| 2 | `categories` | Curated project domains | — |
| 3 | `projects` | Project ventures | `category_id → categories`, `owner_id → users` |
| 4 | `tags` | Normalised tech/topic labels | — |
| 5 | `project_tags` | M:N projects ↔ tags | `project_id → projects`, `tag_id → tags` |
| 6 | `project_members` | Team roster (owner inserted as Founder) | `project_id → projects`, `user_id → users`, UNIQUE(project,user) |
| 7 | `join_requests` | Applications to join a team | `project_id`, `applicant_id`, `reviewed_by → users`; partial unique index for one pending request |
| 8 | `milestones` | Delivery plan | `project_id → projects`, `created_by → users` |
| 9 | `feedback` | Rated reviews | `project_id → projects`, `author_id → users` |
| 10 | `bookmarks` | Saved projects | `project_id → projects`, `user_id → users`, UNIQUE(project,user) |
| 11 | `activity_logs` | Audit trail | `user_id → users` (SET NULL) |

**Normalisation highlights:** category names exist only in `categories`; tags are a separate entity linked through `project_tags` (no comma-separated lists); team roles live in `project_members`; reviewer and author references are foreign keys. Cascading deletes remove dependent rows when a project or user is removed. Indexes cover every foreign key and common filters (`status`, `featured`, `created_at`, slug lookups).

ER diagram: [`docs/diagrams/er-diagram.png`](docs/diagrams/er-diagram.png)

---

## 6. REST API Reference

Base URL: `/api` · All responses use the unified envelope · Protected routes require `Authorization: Bearer <JWT>`.

### Auth & profile

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| POST | `/auth/register` | — | Register student → `201 { token, user }` |
| POST | `/auth/login` | — | Login → `200 { token, user }` |
| POST | `/auth/logout` | Student/Admin | Revoke all tokens (`token_version++`) → `200` |
| GET | `/auth/me` | Student/Admin | Current profile |
| PUT | `/users/me` | Student/Admin | Update name, major, bio |
| PUT | `/users/me/password` | Student/Admin | Change password (revokes sessions) |
| POST | `/users/me/avatar` | Student/Admin | Upload avatar (`multipart/form-data`, ≤ 512 KB) |
| GET | `/users/me/bookmarks` | Student/Admin | Saved projects |
| GET | `/users/me/requests` | Student/Admin | My join applications |

### Projects & catalogue

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| GET | `/projects` | — | Paginated catalogue: `q, category, status, tag, featured, ownerId, sort, page, limit` |
| GET | `/projects/:id` | Optional | Project detail (tags, members, milestones, feedback, viewer context) |
| POST | `/projects` | Student/Admin | Create project → `201` |
| PUT | `/projects/:id` | Owner/Admin | Update project |
| DELETE | `/projects/:id` | Owner/Admin | Delete project (cascades) → `204` |
| PATCH | `/projects/:id/feature` | Admin | Feature / unfeature project |
| POST | `/projects/:id/bookmark` | Student/Admin | Bookmark (idempotent) |
| DELETE | `/projects/:id/bookmark` | Student/Admin | Remove bookmark → `204` |
| GET | `/projects/:id/members` | — | Team roster |

### Team & join requests

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| POST | `/projects/:id/members` | Owner/Admin | Add member directly → `201` |
| PUT | `/projects/:id/members/:memberId` | Owner/Admin | Change member role title |
| DELETE | `/projects/:id/members/:memberId` | Owner/Admin/Self | Remove member / leave team → `204` |
| POST | `/projects/:id/requests` | Student/Admin | Apply to join (role + message) → `201` |
| GET | `/projects/:id/requests` | Owner/Admin | List join requests (optional `status`) |
| PATCH | `/requests/:id` | Owner/Admin | Accept or reject (`{ status }`) |
| DELETE | `/requests/:id` | Applicant | Withdraw pending request |

### Milestones & feedback

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| GET | `/projects/:id/milestones` | — | Public milestone list (with computed `isOverdue`) |
| POST | `/projects/:id/milestones` | Owner/Admin | Add milestone → `201` |
| PUT | `/milestones/:id` | Owner/Admin | Edit milestone |
| PATCH | `/milestones/:id/status` | Owner/Member/Admin | Move status (`planned / in_progress / completed`) |
| DELETE | `/milestones/:id` | Owner/Admin | Delete milestone → `204` |
| GET | `/projects/:id/feedback` | — | Public feedback list |
| POST | `/projects/:id/feedback` | Student/Admin (not owner) | Submit review with optional rating 1–5 → `201` |
| PUT | `/feedback/:id` | Author/Admin | Edit feedback |
| DELETE | `/feedback/:id` | Author/Admin | Delete feedback → `204` |

### Categories, tags, stats & admin

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| GET | `/categories` | — | Categories with project counts |
| POST | `/categories` | Admin | Create category → `201` |
| PUT | `/categories/:id` | Admin | Update category |
| DELETE | `/categories/:id` | Admin | Delete empty category → `204` (409 if in use) |
| GET | `/tags` | — | Tags with usage counts |
| GET | `/stats/overview` | — | Public landing statistics |
| GET | `/health` | — | Service health check |
| GET | `/admin/stats` | Admin | Dashboard aggregates & recent activity |
| GET | `/admin/users` | Admin | Search/filter users (`q, role, status, page, limit`) |
| PATCH | `/admin/users/:id` | Admin | Change role and/or status (revokes sessions) |
| GET | `/admin/activity` | Admin | Audit trail (`limit`) |
| GET | `/admin/export/projects.csv` | Admin | CSV export of all projects |

**Status codes used:** `200 OK`, `201 Created`, `204 No Content`, `400 Bad Request`, `401 Unauthorized`, `403 Forbidden`, `404 Not Found`, `409 Conflict`, `413 Payload Too Large`, `415 Unsupported Media Type`, `500 Internal Server Error`.

Example:

```http
POST /api/projects/1/bookmark
Authorization: Bearer <JWT>
```

```json
{ "code": 0, "message": "Project bookmarked.", "data": { "projectId": 1, "bookmarked": true, "bookmarkCount": 7 } }
```

---

## 7. Getting Started

### Prerequisites

- **Node.js 22 LTS** (or ≥ 20) and npm 10+
- **Git**
- **Google Chrome** (for the Playwright E2E suite; bundled Chromium also works)
- No Cloudflare account is needed for local development — Wrangler emulates Pages, Functions and D1 locally.
- Optional for deployment: Cloudflare account + `wrangler login` (or `CLOUDFLARE_API_TOKEN`).

### 7.1 Install

```bash
git clone https://github.com/NurAlamRakib/launchpad.git
cd launchpad

# root tooling (wrangler, vitest, playwright, typescript, hono)
npm install

# frontend dependencies
npm install --prefix frontend
```

### 7.2 Configure local secrets

```bash
# Windows (PowerShell)
Copy-Item .dev.vars.example .dev.vars
# macOS / Linux
cp .dev.vars.example .dev.vars
```

Edit `.dev.vars` and set a long random `JWT_SECRET` (≥ 32 characters). The local file is git-ignored; never commit real secrets.

### 7.3 Initialise the local D1 database

```bash
npm run db:reset:local
```

This applies `database/schema.sql` (drops and recreates all 11 tables) and loads `database/seed.sql` (9 users, 8 categories, 17 tags, 10 projects, 36 milestones, 23 reviews, 28 bookmarks, 8 join requests, 12 activity entries).

### 7.4 Run the application

**Option A — production-like local server (recommended for demos and E2E):**

```bash
npm run build       # builds frontend/dist
npm run dev:api     # wrangler pages dev on http://127.0.0.1:8788
```

Open <http://127.0.0.1:8788> — static SPA + `/api/*` Functions + local D1, all from one process.

**Option B — hot-reload development:**

```bash
# terminal 1: API + Functions on :8788 (serves the built frontend too)
npm run dev:api

# terminal 2: Vite dev server on :5173 with /api proxy → :8788
npm run dev:web
```

### 7.5 Demo accounts

| Role | Email | Password |
| --- | --- | --- |
| **Administrator** | `admin@launchpad.app` | `Admin@12345` |
| Student (team member) | `rakib@student.nuist.edu.cn` | `Student@12345` |
| Student | `nahidul@student.nuist.edu.cn` | `Student@12345` |
| Student | `jafor@student.nuist.edu.cn` | `Student@12345` |
| Student | `fahim@student.nuist.edu.cn` | `Student@12345` |
| Student | `aisha@student.nuist.edu.cn` | `Student@12345` |
| Student | `lina@student.nuist.edu.cn` | `Student@12345` |
| Student | `omar@student.nuist.edu.cn` | `Student@12345` |
| Student | `mei@student.nuist.edu.cn` | `Student@12345` |

The login page also has **Student demo** and **Admin demo** buttons that fill the form for you. These credentials are for evaluation/demo only — rotate them before any real deployment.

### 7.6 Useful scripts (run from the repository root)

| Script | What it does |
| --- | --- |
| `npm run build` | Type-check + build the React frontend to `frontend/dist` |
| `npm run dev:api` | Start Cloudflare Pages dev server (Functions + D1 + static) on port 8788 |
| `npm run dev:web` | Start Vite dev server on port 5173 with `/api` proxy |
| `npm run preview` | Build then start Pages dev server |
| `npm run db:reset:local` | Re-apply schema and seed to local D1 |
| `npm run typecheck` | TypeScript checks for backend/tests and frontend |
| `npm run test:unit` | 30 Vitest unit tests |
| `npm run test:api` | 92 Vitest API integration tests against a running server |
| `npm run test:e2e` | 20 Playwright end-to-end tests against a running server |
| `npm run deploy` | Build and deploy `frontend/dist` to Cloudflare Pages |

---

## 8. Testing

| Layer | Tool | Location | Count | What it covers |
| --- | --- | --- | --- | --- |
| Unit | Vitest | `backend/tests/unit/` | **30** | PBKDF2 hashing, JWT signing/expiry/tampering, validation, pagination, tags, CSV, image magic bytes, progress |
| API integration | Vitest + `fetch` | `tests/integration/api.test.ts` | **92** | Full REST contract: auth/token revocation, RBAC 401 vs 403, CRUD, search/filter/sort/pagination, join-request workflow, milestones, feedback, categories, admin, CSV, cascades, security headers |
| End-to-end | Playwright (Chrome) | `tests/e2e/app.spec.ts` | **20** | Real browser journeys: guest landing, explore filters, register/login/logout, publish & edit project, apply → accept, milestone completion to 100%, feedback, bookmarks, admin analytics + CSV download, admin moderation, profile/avatar upload, 403/404 guards, mobile responsive |

**Result: 142 / 142 passing.**

```bash
# 1. Unit tests (no server needed)
npm run test:unit

# 2. API integration tests (server on :8788 with a fresh seeded DB)
npm run test:api

# 3. End-to-end tests (fresh seeded DB is recommended)
npm run test:e2e
```

- Unit test JSON report → `test-results/unit-results.json`
- API test JSON report → `test-results/api-results.json`
- E2E JSON + HTML report → `test-results/e2e-results.json`, `playwright-report/`

Detailed test cases, results and the bug log are documented in the **Test Report** deliverable.

---

## 9. Deployment to Cloudflare

Everything runs on Cloudflare's free tier: Pages (static + Functions), D1 (SQLite) and the Workers runtime.

### 9.0 Live production deployment (current)

LaunchPad is **live** at <https://launchpad-7xg.pages.dev> (production branch `main` of the `launchpad` Pages project).

| Resource | Value |
| --- | --- |
| Pages project | `launchpad` → https://launchpad-7xg.pages.dev |
| Pages Functions | `/api/*` → Hono app (46 REST operations) |
| D1 database | `launchpad-db` · id `8512c6dd-51f5-492a-a6af-c9faed9afdba` (region WNAM), bound as `DB` in `wrangler.toml` |
| Schema + demo data | `database/schema.sql` and `database/seed.sql` applied with `wrangler d1 execute --remote` |
| Secret | `JWT_SECRET` stored as an encrypted Pages secret (`wrangler pages secret put`) |
| Verified | `/api/health` 200, SPA routes, login (admin + student), CRUD round-trip against production D1, RBAC 401/403 |

The steps below reproduce the setup from scratch or deploy a new version; `npm run deploy` publishes the current build to the same project.

### 9.1 Create the D1 database

```bash
npx wrangler login
npx wrangler d1 create launchpad-db
```

Copy the returned `database_id` into `wrangler.toml` (already set for the deployed `launchpad-db`; a new database returns a different id).

### 9.2 Apply schema and seed to the remote database

```bash
# one-time schema creation (WARNING: schema.sql drops existing tables first)
npx wrangler d1 execute launchpad-db --remote --file=database/schema.sql

# optional demo data for evaluation
npx wrangler d1 execute launchpad-db --remote --file=database/seed.sql
```

For future schema changes, create incremental migration files instead of re-running the destructive schema.

### 9.3 Set production secrets

```bash
npx wrangler pages secret put JWT_SECRET --project-name launchpad
# paste a long random value, e.g. `openssl rand -base64 48`
```

### 9.4 Create the Pages project and deploy

```bash
npm run build
npx wrangler pages project create launchpad --production-branch=main
npx wrangler pages deploy frontend/dist --project-name=launchpad --branch=main
```

Or push to `main` and let `.github/workflows/deploy.yml` deploy automatically. To enable that workflow, add repository secrets `CLOUDFLARE_API_TOKEN` (Pages Edit permission) and `CLOUDFLARE_ACCOUNT_ID` in GitHub → Settings → Secrets and variables → Actions. If the token is missing the workflow skips deployment gracefully.

### 9.5 How Pages routing works here

- `functions/api/[[route]].ts` intercepts every `/api/*` request and hands it to the Hono app.
- `frontend/public/_redirects` (`/* /index.html 200`) provides SPA fallback for client-side routes such as `/explore` or `/projects/12`.
- `frontend/public/_headers` adds security headers (CSP, X-Frame-Options, nosniff, HSTS-ready cache policy) for static assets.
- API responses add `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` and `Cache-Control: no-store`.

---

## 10. Security Notes

- **Password storage:** PBKDF2-HMAC-SHA256, 100,000 iterations, 16-byte random salt per password, 256-bit derived key, constant-time comparison. Format `pbkdf2-sha256$iterations$salt$hash`. Legacy/weak hashes are transparently upgraded on login.
- **JWT:** HS256, 7-day expiry, claims `sub, email, role, name, ver, iat, exp`. No secrets in payload.
- **Session revocation:** `token_version` checked on every authenticated request — logout, password change, role change and suspension take effect immediately.
- **RBAC:** `requireAuth` (401) and `requireAdmin` (403) middleware; ownership checks live in route handlers (e.g., 403 when a non-owner edits a project).
- **SQL injection:** every query uses D1 prepared statements with bound parameters; sort columns come from a whitelist.
- **XSS:** React escapes output by default; user content is rendered as text (no `dangerouslySetInnerHTML`); repo/demo URLs are restricted to `http(s)`; avatar uploads accept only PNG/JPEG/WebP verified by magic bytes and are size-limited.
- **Input validation:** server-side validation for every field (length, enums, dates, hex colours, URLs, pagination) with consistent `400` envelopes.
- **Abuse resistance:** users cannot review or apply to their own project; a partial unique index prevents duplicate pending applications; category deletion is blocked while in use; team-size limits are enforced on add/accept/apply.
- **Email enumeration:** login returns the same `401 Invalid email or password.` for unknown email and wrong password.

---

## 11. Git Workflow & Team Contributions

- **Branches:** `main` is always demo-ready; features are developed on `feat/*` / `fix/*` branches and merged after review.
- **Commit style:** Conventional Commits (`feat(api): …`, `test(e2e): …`, `fix(web): …`, `docs: …`), small and focused.
- **History:** 30+ meaningful commits by all four members; run `git shortlog -sne` or `git log --oneline` to review.
- **Secrets:** `.dev.vars`, `.env*` and `.wrangler/` are git-ignored; no credentials are committed.

| Member | Primary responsibilities |
| --- | --- |
| Rakib Nur Alam | Team lead · backend foundation, JWT auth & PBKDF2, auth/profile/admin/catalog routes, Hono app & Pages Functions entry, CI & README |
| Md Nahidul Islam | Validation & response layer, project services/routes, join-request workflow, milestone/feedback APIs, unit tests, 92-case integration suite, Playwright E2E suite |
| Jafor Abdullah Bin | Frontend scaffold, design system & theme, Axios API layer, auth context, Explore catalogue, Dashboard, Profile, routing |
| T M Fahim Faisal | Database schema & seed generator, shared UI components & layouts, landing/login/register pages, project detail & form, admin console pages (analytics, users, projects, categories) |

---

## 12. Academic Integrity & AI Tools

- All third-party libraries are open-source and cited in `package.json` / `frontend/package.json` (MIT, Apache-2.0, ISC and BSD licences). No code was copied from another team.
- AI assistants were used as allowed by the course policy: for brainstorming, drafting documentation, and reviewing code. Every line of submitted code was read, tested and is understood by the team; members can explain the schema, API logic and frontend flow during the defense.
- All written deliverables are in English; code comments are in English.

---

## 13. License

[MIT](LICENSE) © 2026 LaunchPad Team (Group 14)
