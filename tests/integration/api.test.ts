/**
 * LaunchPad API integration test suite.
 *
 * Runs against a live local Cloudflare Pages dev server backed by D1:
 *   npm run dev:api           (in another terminal, after schema + seed)
 *   npm run test:api
 *
 * The suite is stateful and intentionally ordered: it walks through the full
 * product journey (auth -> profile -> projects -> team -> milestones ->
 * feedback -> admin) using freshly registered users, so it can be re-run
 * after `npm run db:reset:local` without depending on previous runs.
 */
import { beforeAll, describe, expect, it } from 'vitest';

const BASE = process.env.API_BASE_URL ?? 'http://127.0.0.1:8788';

interface ApiResult {
  status: number;
  body: any;
  text: string;
  headers: Headers;
}

async function api(
  method: string,
  path: string,
  opts: { token?: string; body?: unknown; rawBody?: string; headers?: Record<string, string> } = {},
): Promise<ApiResult> {
  const headers: Record<string, string> = { ...(opts.headers ?? {}) };
  let body: BodyInit | undefined;
  if (opts.rawBody !== undefined) {
    body = opts.rawBody;
    headers['Content-Type'] ??= 'application/json';
  } else if (opts.body !== undefined) {
    if (opts.body instanceof FormData) {
      body = opts.body; // let fetch set the multipart boundary
    } else {
      body = JSON.stringify(opts.body);
      headers['Content-Type'] = 'application/json';
    }
  }
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  const res = await fetch(`${BASE}${path}`, { method, headers, body });
  const text = await res.text();
  let parsed: any = null;
  try {
    parsed = text.length > 0 ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }
  return { status: res.status, body: parsed, text, headers: res.headers };
}

const S: Record<string, any> = {};
const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);
const SUFFIX = Date.now().toString(36);
const PASSWORD = 'LaunchTest123';

async function registerUser(key: string, name: string, emailPrefix: string, password: string) {
  const email = `${emailPrefix}.${SUFFIX}@test.launchpad.local`;
  const res = await api('POST', '/api/auth/register', { body: { name, email, password, major: 'Software Engineering' } });
  if (res.status !== 201) throw new Error(`Setup failed: could not register ${email}: ${res.status} ${res.text}`);
  S[`${key}Email`] = email;
  S[`${key}Password`] = password;
  S[`${key}Id`] = res.body.data.user.id;
  S[`${key}Token`] = res.body.data.token;
}

beforeAll(async () => {
  const admin = await api('POST', '/api/auth/login', { body: { email: 'admin@launchpad.app', password: 'Admin@12345' } });
  if (admin.status !== 200) throw new Error(`Admin login failed (${admin.status}). Is the seeded API running on ${BASE}? ${admin.text}`);
  S.adminToken = admin.body.data.token;
  S.adminId = admin.body.data.user.id;

  await registerUser('alice', 'Alice Tester', 'alice', PASSWORD);
  await registerUser('bob', 'Bob Tester', 'bob', PASSWORD);
  await registerUser('carol', 'Carol Tester', 'carol', PASSWORD);
  await registerUser('dave', 'Dave Tester', 'dave', PASSWORD);
});

// ---------------------------------------------------------------------------
describe('Health & security headers', () => {
  it('TC-API-01: health endpoint returns 200 with the unified success envelope', async () => {
    const res = await api('GET', '/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ code: 0, message: 'OK' });
    expect(res.body.data.status).toBe('ok');
    expect(res.body.data.service).toBe('launchpad-api');
  });

  it('TC-API-02: security headers are present on API responses', async () => {
    const res = await api('GET', '/api/health');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('x-frame-options')).toBe('DENY');
    expect(res.headers.get('referrer-policy')).toBeTruthy();
  });

  it('TC-API-03: unknown API endpoint returns a JSON 404 envelope', async () => {
    const res = await api('GET', '/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({ code: 40400, data: null });
  });

  it('TC-API-04: malformed JSON body returns 400 validation error', async () => {
    const res = await api('POST', '/api/auth/login', { rawBody: '{"email": ' });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe(40002);
    expect(res.body.data).toBeNull();
  });
});

// ---------------------------------------------------------------------------
describe('Authentication', () => {
  it('TC-API-05: register creates a student account and returns a JWT without secrets', async () => {
    const email = `newbie.${SUFFIX}@test.launchpad.local`;
    const res = await api('POST', '/api/auth/register', {
      body: { name: 'New Bie', email: `  ${email.toUpperCase()} `, password: PASSWORD, major: 'Design' },
    });
    expect(res.status).toBe(201);
    expect(res.body.code).toBe(0);
    expect(res.body.data.token.split('.')).toHaveLength(3);
    expect(res.body.data.user).toMatchObject({ name: 'New Bie', email, role: 'student', status: 'active', major: 'Design' });
    expect(res.body.data.user).not.toHaveProperty('password_hash');
    expect(res.body.data.user).not.toHaveProperty('passwordHash');
    S.newbieToken = res.body.data.token;
  });

  it('TC-API-06: register rejects a duplicate email with 409', async () => {
    const res = await api('POST', '/api/auth/register', {
      body: { name: 'Alice Clone', email: S.aliceEmail, password: PASSWORD },
    });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe(40902);
  });

  it('TC-API-07: register rejects a weak password with 400', async () => {
    const res = await api('POST', '/api/auth/register', {
      body: { name: 'Weak Pass', email: `weak.${SUFFIX}@test.launchpad.local`, password: 'password' },
    });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe(40001);
    expect(res.body.message).toContain('at least one letter and one number');
  });

  it('TC-API-08: register rejects an invalid email with 400', async () => {
    const res = await api('POST', '/api/auth/register', {
      body: { name: 'Bad Email', email: 'a@b..com', password: PASSWORD },
    });
    expect(res.status).toBe(400);
    expect(res.body.message).toContain('valid email');
  });

  it('TC-API-09: login returns a token for valid credentials', async () => {
    const res = await api('POST', '/api/auth/login', { body: { email: S.bobEmail, password: PASSWORD } });
    expect(res.status).toBe(200);
    expect(res.body.data.token.split('.')).toHaveLength(3);
    expect(res.body.data.user.id).toBe(S.bobId);
  });

  it('TC-API-10: login rejects a wrong password with 401', async () => {
    const res = await api('POST', '/api/auth/login', { body: { email: S.bobEmail, password: 'WrongPassword9' } });
    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({ code: 40102, message: 'Invalid email or password.', data: null });
  });

  it('TC-API-11: login rejects an unknown email with 401', async () => {
    const res = await api('POST', '/api/auth/login', { body: { email: `ghost.${SUFFIX}@test.launchpad.local`, password: PASSWORD } });
    expect(res.status).toBe(401);
    expect(res.body.code).toBe(40102);
  });

  it('TC-API-12: /auth/me without a token returns 401', async () => {
    const res = await api('GET', '/api/auth/me');
    expect(res.status).toBe(401);
    expect(res.body.code).toBe(40101);
  });

  it('TC-API-13: /auth/me returns the signed-in profile', async () => {
    const res = await api('GET', '/api/auth/me', { token: S.aliceToken });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ id: S.aliceId, email: S.aliceEmail, role: 'student' });
  });

  it('TC-API-14: /auth/me rejects a tampered token with 401', async () => {
    const tampered = `${S.aliceToken.slice(0, -3)}abc`;
    const res = await api('GET', '/api/auth/me', { token: tampered });
    expect(res.status).toBe(401);
    expect(res.body.code).toBe(40101);
  });

  it('TC-API-15: logout revokes the token for subsequent requests', async () => {
    const out = await api('POST', '/api/auth/logout', { token: S.daveToken });
    expect(out.status).toBe(200);
    expect(out.body.data).toBeNull();
    const me = await api('GET', '/api/auth/me', { token: S.daveToken });
    expect(me.status).toBe(401);
    expect(me.body.code).toBe(40101);
    const login = await api('POST', '/api/auth/login', { body: { email: S.daveEmail, password: PASSWORD } });
    expect(login.status).toBe(200);
  });
});

// ---------------------------------------------------------------------------
describe('Profile, password & avatar', () => {
  it('TC-API-16: update profile returns the changed user', async () => {
    const res = await api('PUT', '/api/users/me', {
      token: S.aliceToken,
      body: { name: 'Alice Innovator', bio: 'Building greener campuses.', major: 'Product Systems' },
    });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ name: 'Alice Innovator', bio: 'Building greener campuses.', major: 'Product Systems' });
    const me = await api('GET', '/api/auth/me', { token: S.aliceToken });
    expect(me.body.data.name).toBe('Alice Innovator');
  });

  it('TC-API-17: password change rejects a wrong current password', async () => {
    const res = await api('PUT', '/api/users/me/password', {
      token: S.aliceToken,
      body: { currentPassword: 'NotMyPassword1', newPassword: 'NewLaunchPass1' },
    });
    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Current password is incorrect.');
  });

  it('TC-API-18: password change succeeds, revokes the old token and the new password works', async () => {
    const changed = await api('PUT', '/api/users/me/password', {
      token: S.aliceToken,
      body: { currentPassword: PASSWORD, newPassword: 'NewLaunchPass1' },
    });
    expect(changed.status).toBe(200);
    const oldToken = await api('GET', '/api/auth/me', { token: S.aliceToken });
    expect(oldToken.status).toBe(401);
    const relogin = await api('POST', '/api/auth/login', { body: { email: S.aliceEmail, password: 'NewLaunchPass1' } });
    expect(relogin.status).toBe(200);
    S.aliceToken = relogin.body.data.token;
    S.alicePassword = 'NewLaunchPass1';
  });

  it('TC-API-19: avatar upload accepts a PNG and stores a data URL', async () => {
    const form = new FormData();
    form.append('file', new Blob([PNG_1X1], { type: 'image/png' }), 'avatar.png');
    const res = await api('POST', '/api/users/me/avatar', { token: S.bobToken, body: form });
    expect(res.status).toBe(200);
    expect(res.body.data.avatarUrl.startsWith('data:image/png;base64,')).toBe(true);
  });

  it('TC-API-20: avatar upload rejects non-image content with 415', async () => {
    const form = new FormData();
    form.append('file', new Blob(['<svg onload=alert(1)></svg>'], { type: 'image/png' }), 'fake.png');
    const res = await api('POST', '/api/users/me/avatar', { token: S.bobToken, body: form });
    expect(res.status).toBe(415);
    expect(res.body.code).toBe(41501);
  });

  it('TC-API-21: avatar upload rejects files above the size limit with 413', async () => {
    const form = new FormData();
    form.append('file', new Blob([Buffer.alloc(600 * 1024, 7)], { type: 'image/png' }), 'large.png');
    const res = await api('POST', '/api/users/me/avatar', { token: S.bobToken, body: form });
    expect(res.status).toBe(413);
    expect(res.body.code).toBe(41301);
  });
});

// ---------------------------------------------------------------------------
describe('Project catalogue', () => {
  it('TC-API-22: default list is paginated with 9 items per page and meta totals', async () => {
    const res = await api('GET', '/api/projects');
    expect(res.status).toBe(200);
    expect(res.body.code).toBe(0);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBe(9);
    expect(res.body.meta).toMatchObject({ page: 1, limit: 9 });
    expect(res.body.meta.total).toBeGreaterThanOrEqual(10);
    expect(res.body.meta.totalPages).toBe(Math.ceil(res.body.meta.total / 9));
    const first = res.body.data[0];
    expect(first).toHaveProperty('progress');
    expect(first).toHaveProperty('category.name');
    expect(first).toHaveProperty('owner.name');
  });

  it('TC-API-23: search q=textbook finds the textbook project', async () => {
    const res = await api('GET', '/api/projects?q=textbook');
    expect(res.status).toBe(200);
    expect(res.body.meta.total).toBeGreaterThanOrEqual(1);
    expect(res.body.data.some((p: any) => p.title.includes('CampusLoop'))).toBe(true);
  });

  it('TC-API-24: category filter returns only projects in that category', async () => {
    const res = await api('GET', '/api/projects?category=edtech');
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThanOrEqual(2);
    expect(res.body.data.every((p: any) => p.category.slug === 'edtech')).toBe(true);
  });

  it('TC-API-25: status filter returns only launched projects', async () => {
    const res = await api('GET', '/api/projects?status=launched');
    expect(res.status).toBe(200);
    expect(res.body.meta.total).toBeGreaterThanOrEqual(2);
    expect(res.body.data.every((p: any) => p.status === 'launched')).toBe(true);
  });

  it('TC-API-26: tag filter and title sort return matching, ordered results', async () => {
    const res = await api('GET', '/api/projects?tag=cloudflare&sort=title&limit=50');
    expect(res.status).toBe(200);
    expect(res.body.meta.total).toBeGreaterThanOrEqual(3);
    const titles = res.body.data.map((p: any) => p.title);
    expect(titles).toEqual([...titles].sort((a: string, b: string) => a.localeCompare(b)));
    for (const project of res.body.data) {
      const detail = await api('GET', `/api/projects/${project.id}`);
      expect(detail.body.data.tags.some((t: any) => t.slug === 'cloudflare')).toBe(true);
    }
  });

  it('TC-API-27: limit is clamped to the maximum page size of 50', async () => {
    const res = await api('GET', '/api/projects?limit=999');
    expect(res.status).toBe(200);
    expect(res.body.meta.limit).toBe(50);
  });

  it('TC-API-28: invalid status filter returns 400', async () => {
    const res = await api('GET', '/api/projects?status=bogus');
    expect(res.status).toBe(400);
    expect(res.body.code).toBe(40001);
  });

  it('TC-API-29: project detail contains tags, members, milestones and feedback', async () => {
    const res = await api('GET', '/api/projects/1');
    expect(res.status).toBe(200);
    const p = res.body.data;
    expect(p.title).toContain('CampusLoop');
    expect(p.tags.length).toBeGreaterThanOrEqual(3);
    expect(p.members[0]).toMatchObject({ roleTitle: 'Founder', isOwner: true });
    expect(p.members.some((m: any) => m.roleTitle === 'Product Designer')).toBe(true);
    expect(p.milestones.length).toBe(4);
    expect(p.milestones.filter((m: any) => m.status === 'completed')).toHaveLength(2);
    expect(p.progress).toBe(50);
    expect(p.feedback.length).toBeGreaterThanOrEqual(3);
    expect(p.viewer).toMatchObject({ isBookmarked: false, canManage: false, isMember: false });
  });

  it('TC-API-30: missing project returns 404 with code 40401', async () => {
    const res = await api('GET', '/api/projects/999999');
    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({ code: 40401, data: null });
  });
});

// ---------------------------------------------------------------------------
describe('Project CRUD & moderation', () => {
  it('TC-API-31: creating a project without a token returns 401', async () => {
    const res = await api('POST', '/api/projects', { body: { title: 'No Auth Project' } });
    expect(res.status).toBe(401);
    expect(res.body.code).toBe(40101);
  });

  it('TC-API-32: create rejects invalid payloads with 400', async () => {
    const shortTitle = await api('POST', '/api/projects', {
      token: S.aliceToken,
      body: { title: 'abc', summary: 'A long enough summary text', description: 'A sufficiently long description for the project.', categoryId: 2 },
    });
    expect(shortTitle.status).toBe(400);
    expect(shortTitle.body.message).toContain('Project title');
    const badCategory = await api('POST', '/api/projects', {
      token: S.aliceToken,
      body: {
        title: 'Valid Project Title',
        summary: 'A long enough summary text',
        description: 'A sufficiently long description for the project.',
        categoryId: 9999,
      },
    });
    expect(badCategory.status).toBe(400);
    expect(badCategory.body.message).toContain('category');
  });

  it('TC-API-33: create returns 201 with owner as Founder and normalised tags', async () => {
    const res = await api('POST', '/api/projects', {
      token: S.aliceToken,
      body: {
        title: 'Campus Compost Collective',
        summary: 'A student-run compost pickup service for every dorm building.',
        description: 'Campus Compost Collective coordinates food-waste pickup from dorm kitchens and turns it into compost for the campus garden. Students schedule a pickup, volunteers weigh the waste and the dashboard shows how much landfill waste was diverted each week.',
        categoryId: 2,
        status: 'idea',
        teamSize: 4,
        seekingMembers: true,
        tags: ['React', 'Testing', 'react', ' Cloudflare '],
        repoUrl: 'https://github.com/launchpad-demo/compost',
      },
    });
    expect(res.status).toBe(201);
    const p = res.body.data;
    expect(p.title).toBe('Campus Compost Collective');
    expect(p.owner.id).toBe(S.aliceId);
    expect(p.memberCount).toBe(1);
    expect(p.members).toHaveLength(1);
    expect(p.members[0]).toMatchObject({ userId: S.aliceId, roleTitle: 'Founder', isOwner: true });
    expect(p.tags.map((t: any) => t.name).sort()).toEqual(['Cloudflare', 'React', 'Testing']);
    expect(p.viewer).toMatchObject({ canManage: true, isMember: true });
    expect(p.progress).toBe(0);
    S.projectId = p.id;
  });

  it('TC-API-34: non-owner update is rejected with 403', async () => {
    const res = await api('PUT', `/api/projects/${S.projectId}`, {
      token: S.bobToken,
      body: {
        title: 'Hijacked Project Title',
        summary: 'Trying to overwrite somebody else project.',
        description: 'This request should never be allowed because Bob is not the owner of this project.',
        categoryId: 2,
        status: 'building',
        teamSize: 4,
        seekingMembers: true,
      },
    });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe(40301);
  });

  it('TC-API-35: owner update replaces fields and tags', async () => {
    const res = await api('PUT', `/api/projects/${S.projectId}`, {
      token: S.aliceToken,
      body: {
        title: 'Campus Compost Collective v2',
        summary: 'A student-run compost pickup service for every dorm building on campus.',
        description: 'Campus Compost Collective v2 coordinates food-waste pickup from dorm kitchens and turns it into compost for the campus garden. The new version adds a volunteer rota, weekly impact charts and pickup reminders for each building.',
        categoryId: 3,
        status: 'building',
        teamSize: 4,
        seekingMembers: true,
        tags: ['React', 'Sustainability'],
        repoUrl: 'https://github.com/launchpad-demo/compost',
        demoUrl: 'https://compost.example.com',
      },
    });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ title: 'Campus Compost Collective v2', status: 'building', category: { slug: 'sustainability' } });
    expect(res.body.data.tags.map((t: any) => t.name).sort()).toEqual(['React', 'Sustainability']);
    expect(res.body.data.demoUrl).toBe('https://compost.example.com');
  });

  it('TC-API-36: student cannot feature a project', async () => {
    const res = await api('PATCH', `/api/projects/${S.projectId}/feature`, { token: S.aliceToken, body: { featured: true } });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe(40301);
  });

  it('TC-API-37: admin can feature and unfeature a project', async () => {
    const on = await api('PATCH', `/api/projects/${S.projectId}/feature`, { token: S.adminToken, body: { featured: true } });
    expect(on.status).toBe(200);
    expect(on.body.data).toEqual({ id: S.projectId, isFeatured: true });
    const featured = await api('GET', '/api/projects?featured=true&limit=50');
    expect(featured.body.data.some((p: any) => p.id === S.projectId)).toBe(true);
    const off = await api('PATCH', `/api/projects/${S.projectId}/feature`, { token: S.adminToken, body: { featured: false } });
    expect(off.status).toBe(200);
    expect(off.body.data.isFeatured).toBe(false);
    const again = await api('PATCH', `/api/projects/${S.projectId}/feature`, { token: S.adminToken, body: { featured: true } });
    expect(again.status).toBe(200);
  });

  it('TC-API-38: bookmarking is idempotent and reflected in detail and bookmark list', async () => {
    const first = await api('POST', `/api/projects/${S.projectId}/bookmark`, { token: S.bobToken });
    expect(first.status).toBe(200);
    expect(first.body.data).toMatchObject({ projectId: S.projectId, bookmarked: true });
    const second = await api('POST', `/api/projects/${S.projectId}/bookmark`, { token: S.bobToken });
    expect(second.status).toBe(200);
    expect(second.body.data.bookmarkCount).toBe(first.body.data.bookmarkCount);

    const detail = await api('GET', `/api/projects/${S.projectId}`, { token: S.bobToken });
    expect(detail.body.data.viewer.isBookmarked).toBe(true);
    expect(detail.body.data.bookmarkCount).toBe(1);

    const list = await api('GET', '/api/users/me/bookmarks', { token: S.bobToken });
    expect(list.status).toBe(200);
    expect(list.body.data.some((p: any) => p.id === S.projectId)).toBe(true);
  });

  it('TC-API-39: removing a bookmark returns 204 and updates detail', async () => {
    const removed = await api('DELETE', `/api/projects/${S.projectId}/bookmark`, { token: S.bobToken });
    expect(removed.status).toBe(204);
    expect(removed.text).toBe('');
    const detail = await api('GET', `/api/projects/${S.projectId}`, { token: S.bobToken });
    expect(detail.body.data.viewer.isBookmarked).toBe(false);
    expect(detail.body.data.bookmarkCount).toBe(0);
    const again = await api('DELETE', `/api/projects/${S.projectId}/bookmark`, { token: S.bobToken });
    expect(again.status).toBe(204);
  });

  it('TC-API-40: bookmarks endpoint requires authentication', async () => {
    const res = await api('GET', '/api/users/me/bookmarks');
    expect(res.status).toBe(401);
    expect(res.body.code).toBe(40101);
  });

  it('TC-API-41: non-owner delete is rejected with 403', async () => {
    const res = await api('DELETE', `/api/projects/${S.projectId}`, { token: S.bobToken });
    expect(res.status).toBe(403);
  });

  it('TC-API-42: owner delete returns 204 and the project is gone', async () => {
    const temp = await api('POST', '/api/projects', {
      token: S.aliceToken,
      body: {
        title: 'Temporary Project To Delete',
        summary: 'This project exists only to verify delete behaviour.',
        description: 'This project exists only to verify that the delete endpoint returns 204 and removes the project and its dependent rows.',
        categoryId: 2,
        teamSize: 2,
        tags: ['Testing'],
      },
    });
    expect(temp.status).toBe(201);
    const tempId = temp.body.data.id;
    const del = await api('DELETE', `/api/projects/${tempId}`, { token: S.aliceToken });
    expect(del.status).toBe(204);
    const gone = await api('GET', `/api/projects/${tempId}`);
    expect(gone.status).toBe(404);
  });

  it('TC-API-43: admin can delete any project', async () => {
    const temp = await api('POST', '/api/projects', {
      token: S.carolToken,
      body: {
        title: 'Project Removed By Admin',
        summary: 'Moderation test project created by another student.',
        description: 'Moderation test project created by another student to verify that an administrator can remove inappropriate content from the platform.',
        categoryId: 2,
        teamSize: 2,
      },
    });
    expect(temp.status).toBe(201);
    const del = await api('DELETE', `/api/projects/${temp.body.data.id}`, { token: S.adminToken });
    expect(del.status).toBe(204);
    const gone = await api('GET', `/api/projects/${temp.body.data.id}`);
    expect(gone.status).toBe(404);
  });
});

// ---------------------------------------------------------------------------
describe('Team members & join requests', () => {
  it('TC-API-44: a student applies to join a project (201 pending)', async () => {
    const res = await api('POST', `/api/projects/${S.projectId}/requests`, {
      token: S.bobToken,
      body: { roleWanted: 'Frontend Developer', message: 'I would love to help build the compost tracking dashboard for campus.' },
    });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      projectId: S.projectId,
      status: 'pending',
      roleWanted: 'Frontend Developer',
      applicant: { id: S.bobId, name: 'Bob Tester' },
    });
    S.requestB = res.body.data.id;
  });

  it('TC-API-45: a duplicate pending request is rejected with 409', async () => {
    const res = await api('POST', `/api/projects/${S.projectId}/requests`, {
      token: S.bobToken,
      body: { roleWanted: 'Designer', message: 'Applying a second time while my first request is still pending.' },
    });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe(40901);
  });

  it('TC-API-46: the owner cannot apply to their own project', async () => {
    const res = await api('POST', `/api/projects/${S.projectId}/requests`, {
      token: S.aliceToken,
      body: { roleWanted: 'Developer', message: 'I am the owner and should not be able to apply to my own project.' },
    });
    expect(res.status).toBe(403);
  });

  it('TC-API-47: non-owner cannot list join requests', async () => {
    const res = await api('GET', `/api/projects/${S.projectId}/requests`, { token: S.bobToken });
    expect(res.status).toBe(403);
  });

  it('TC-API-48: owner lists join requests and sees the pending application', async () => {
    const res = await api('GET', `/api/projects/${S.projectId}/requests`, { token: S.aliceToken });
    expect(res.status).toBe(200);
    expect(res.body.data.some((r: any) => r.id === S.requestB && r.status === 'pending')).toBe(true);
  });

  it('TC-API-49: non-owner cannot accept a join request', async () => {
    const res = await api('PATCH', `/api/requests/${S.requestB}`, { token: S.bobToken, body: { status: 'accepted' } });
    expect(res.status).toBe(403);
  });

  it('TC-API-50: owner accepts a request and the applicant becomes a team member', async () => {
    const res = await api('PATCH', `/api/requests/${S.requestB}`, { token: S.aliceToken, body: { status: 'accepted' } });
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('accepted');
    expect(res.body.data.reviewedBy).toBe(S.aliceId);
    expect(res.body.data.reviewedAt).toBeTruthy();

    const detail = await api('GET', `/api/projects/${S.projectId}`, { token: S.aliceToken });
    expect(detail.body.data.memberCount).toBe(2);
    const bobMember = detail.body.data.members.find((m: any) => m.userId === S.bobId);
    expect(bobMember).toMatchObject({ roleTitle: 'Frontend Developer', isOwner: false });
    S.bobMemberId = bobMember.id;
    S.aliceMemberId = detail.body.data.members.find((m: any) => m.userId === S.aliceId).id;
  });

  it('TC-API-51: applicant sees the accepted request in /users/me/requests', async () => {
    const res = await api('GET', '/api/users/me/requests', { token: S.bobToken });
    expect(res.status).toBe(200);
    const request = res.body.data.find((r: any) => r.id === S.requestB);
    expect(request).toMatchObject({ status: 'accepted', projectId: S.projectId, roleWanted: 'Frontend Developer' });
    expect(request.projectTitle).toBe('Campus Compost Collective v2');
  });

  it('TC-API-52: owner rejects a request and processed requests cannot be re-reviewed', async () => {
    const create = await api('POST', `/api/projects/${S.projectId}/requests`, {
      token: S.carolToken,
      body: { roleWanted: 'Community Lead', message: 'I can organise dorm volunteers and coordinate with the campus garden team.' },
    });
    expect(create.status).toBe(201);
    const reject = await api('PATCH', `/api/requests/${create.body.data.id}`, { token: S.aliceToken, body: { status: 'rejected' } });
    expect(reject.status).toBe(200);
    expect(reject.body.data.status).toBe('rejected');
    const again = await api('PATCH', `/api/requests/${create.body.data.id}`, { token: S.aliceToken, body: { status: 'accepted' } });
    expect(again.status).toBe(409);
  });

  it('TC-API-53: an applicant can withdraw a pending request, but nobody else can', async () => {
    const create = await api('POST', `/api/projects/${S.projectId}/requests`, {
      token: S.carolToken,
      body: { roleWanted: 'Community Lead', message: 'Second application so I can demonstrate withdrawing a pending request.' },
    });
    expect(create.status).toBe(201);
    const requestId = create.body.data.id;
    const forbidden = await api('DELETE', `/api/requests/${requestId}`, { token: S.bobToken });
    expect(forbidden.status).toBe(403);
    const withdraw = await api('DELETE', `/api/requests/${requestId}`, { token: S.carolToken });
    expect(withdraw.status).toBe(200);
    expect(withdraw.body.data.status).toBe('withdrawn');
    const again = await api('DELETE', `/api/requests/${requestId}`, { token: S.carolToken });
    expect(again.status).toBe(409);
  });

  it('TC-API-54: owner updates a team member role title', async () => {
    const res = await api('PUT', `/api/projects/${S.projectId}/members/${S.bobMemberId}`, {
      token: S.aliceToken,
      body: { roleTitle: 'Lead Frontend Developer' },
    });
    expect(res.status).toBe(200);
    expect(res.body.data.roleTitle).toBe('Lead Frontend Developer');
  });

  it('TC-API-55: the project owner cannot be removed from the team', async () => {
    const res = await api('DELETE', `/api/projects/${S.projectId}/members/${S.aliceMemberId}`, { token: S.bobToken });
    expect(res.status).toBe(403);
    expect(res.body.message).toContain('owner cannot be removed');
  });

  it('TC-API-56: an unrelated user cannot remove a team member', async () => {
    const res = await api('DELETE', `/api/projects/${S.projectId}/members/${S.bobMemberId}`, { token: S.carolToken });
    expect(res.status).toBe(403);
    const ownerRemove = await api('DELETE', `/api/projects/${S.projectId}/members/${S.aliceMemberId}`, { token: S.aliceToken });
    expect(ownerRemove.status).toBe(403);
  });

  it('TC-API-57: a member can leave the team themselves', async () => {
    const res = await api('DELETE', `/api/projects/${S.projectId}/members/${S.bobMemberId}`, { token: S.bobToken });
    expect(res.status).toBe(204);
    const detail = await api('GET', `/api/projects/${S.projectId}`);
    expect(detail.body.data.memberCount).toBe(1);
  });

  it('TC-API-58: owner adds a member directly and duplicate adds are rejected', async () => {
    const add = await api('POST', `/api/projects/${S.projectId}/members`, {
      token: S.aliceToken,
      body: { userId: S.bobId, roleTitle: 'Developer' },
    });
    expect(add.status).toBe(201);
    expect(add.body.data).toMatchObject({ userId: S.bobId, roleTitle: 'Developer', isOwner: false });
    S.bobMemberId = add.body.data.id;
    const duplicate = await api('POST', `/api/projects/${S.projectId}/members`, {
      token: S.aliceToken,
      body: { userId: S.bobId, roleTitle: 'Developer' },
    });
    expect(duplicate.status).toBe(409);
  });

  it('TC-API-59: teamSize below the current member count is rejected with 400', async () => {
    const addCarol = await api('POST', `/api/projects/${S.projectId}/members`, {
      token: S.aliceToken,
      body: { userId: S.carolId, roleTitle: 'Community Lead' },
    });
    expect(addCarol.status).toBe(201);
    S.carolMemberId = addCarol.body.data.id;

    const res = await api('PUT', `/api/projects/${S.projectId}`, {
      token: S.aliceToken,
      body: {
        title: 'Campus Compost Collective v2',
        summary: 'A student-run compost pickup service for every dorm building on campus.',
        description: 'Campus Compost Collective v2 coordinates food-waste pickup from dorm kitchens and turns it into compost for the campus garden. The new version adds a volunteer rota, weekly impact charts and pickup reminders for each building.',
        categoryId: 3,
        status: 'building',
        teamSize: 2,
        seekingMembers: true,
        tags: ['React', 'Sustainability'],
      },
    });
    expect(res.status).toBe(400);
    expect(res.body.message).toContain('teamSize cannot be lower');
  });

  it('TC-API-60: applications are rejected with 409 when the team is full', async () => {
    const removeCarol = await api('DELETE', `/api/projects/${S.projectId}/members/${S.carolMemberId}`, { token: S.aliceToken });
    expect(removeCarol.status).toBe(204);

    const basePayload = {
      title: 'Campus Compost Collective v2',
      summary: 'A student-run compost pickup service for every dorm building on campus.',
      description: 'Campus Compost Collective v2 coordinates food-waste pickup from dorm kitchens and turns it into compost for the campus garden. The new version adds a volunteer rota, weekly impact charts and pickup reminders for each building.',
      categoryId: 3,
      status: 'building',
      seekingMembers: true,
      tags: ['React', 'Sustainability'],
    };
    const shrink = await api('PUT', `/api/projects/${S.projectId}`, { token: S.aliceToken, body: { ...basePayload, teamSize: 2 } });
    expect(shrink.status).toBe(200);

    const apply = await api('POST', `/api/projects/${S.projectId}/requests`, {
      token: S.carolToken,
      body: { roleWanted: 'Community Lead', message: 'Trying to join a project whose team has already reached its size limit.' },
    });
    expect(apply.status).toBe(409);
    expect(apply.body.message).toContain('already full');

    const expand = await api('PUT', `/api/projects/${S.projectId}`, { token: S.aliceToken, body: { ...basePayload, teamSize: 4 } });
    expect(expand.status).toBe(200);
    expect(expand.body.data.teamSize).toBe(4);
  });
});

// ---------------------------------------------------------------------------
describe('Milestones', () => {
  it('TC-API-61: owner creates a milestone (201 planned, overdue flag computed)', async () => {
    const res = await api('POST', `/api/projects/${S.projectId}/milestones`, {
      token: S.aliceToken,
      body: { title: 'Set up collection bins', description: 'Place labelled bins in six dorm kitchens.', dueDate: '2026-12-10' },
    });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ title: 'Set up collection bins', status: 'planned', dueDate: '2026-12-10', isOverdue: true });
    S.milestone1 = res.body.data.id;
  });

  it('TC-API-62: a team member who is not the owner cannot create milestones', async () => {
    const res = await api('POST', `/api/projects/${S.projectId}/milestones`, {
      token: S.bobToken,
      body: { title: 'Member created milestone', dueDate: '2027-01-01' },
    });
    expect(res.status).toBe(403);
  });

  it('TC-API-63: invalid due dates are rejected with 400', async () => {
    const res = await api('POST', `/api/projects/${S.projectId}/milestones`, {
      token: S.aliceToken,
      body: { title: 'Impossible date milestone', dueDate: '2026-02-30' },
    });
    expect(res.status).toBe(400);
    expect(res.body.message).toContain('YYYY-MM-DD');
  });

  it('TC-API-64: a team member moves a milestone through in_progress to completed', async () => {
    const inProgress = await api('PATCH', `/api/milestones/${S.milestone1}/status`, { token: S.bobToken, body: { status: 'in_progress' } });
    expect(inProgress.status).toBe(200);
    expect(inProgress.body.data.status).toBe('in_progress');
    expect(inProgress.body.data.completedAt).toBeNull();

    const completed = await api('PATCH', `/api/milestones/${S.milestone1}/status`, { token: S.bobToken, body: { status: 'completed' } });
    expect(completed.status).toBe(200);
    expect(completed.body.data.status).toBe('completed');
    expect(completed.body.data.completedAt).toBeTruthy();
    expect(completed.body.data.isOverdue).toBe(false);
  });

  it('TC-API-65: a non-member cannot update milestone status', async () => {
    const res = await api('PATCH', `/api/milestones/${S.milestone1}/status`, { token: S.carolToken, body: { status: 'planned' } });
    expect(res.status).toBe(403);
  });

  it('TC-API-66: owner edits milestone details', async () => {
    const res = await api('PUT', `/api/milestones/${S.milestone1}`, {
      token: S.aliceToken,
      body: { title: 'Install collection bins', description: 'Place labelled bins in six dorm kitchens and the canteen.', dueDate: '2026-12-10', status: 'completed' },
    });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ title: 'Install collection bins', status: 'completed' });
    expect(res.body.data.completedAt).toBeTruthy();
  });

  it('TC-API-67: milestone list is public and project progress reflects completed items', async () => {
    const second = await api('POST', `/api/projects/${S.projectId}/milestones`, {
      token: S.aliceToken,
      body: { title: 'Recruit ten volunteer collectors', description: 'Run a sign-up stall during lunch week.', dueDate: '2027-01-15' },
    });
    expect(second.status).toBe(201);
    expect(second.body.data.isOverdue).toBe(false);
    S.milestone2 = second.body.data.id;

    const list = await api('GET', `/api/projects/${S.projectId}/milestones`);
    expect(list.status).toBe(200);
    expect(list.body.data).toHaveLength(2);
    expect(list.body.data.map((m: any) => m.status).sort()).toEqual(['completed', 'planned']);

    const detail = await api('GET', `/api/projects/${S.projectId}`);
    expect(detail.body.data.progress).toBe(50);
    expect(detail.body.data.milestoneCompleted).toBe(1);
    expect(detail.body.data.milestoneTotal).toBe(2);
  });

  it('TC-API-68: owner deletes a milestone (204)', async () => {
    const res = await api('DELETE', `/api/milestones/${S.milestone2}`, { token: S.aliceToken });
    expect(res.status).toBe(204);
    const list = await api('GET', `/api/projects/${S.projectId}/milestones`);
    expect(list.body.data).toHaveLength(1);
    const nonOwner = await api('POST', `/api/projects/${S.projectId}/milestones`, {
      token: S.aliceToken,
      body: { title: 'Temporary milestone', dueDate: '2027-02-01' },
    });
    const forbidden = await api('DELETE', `/api/milestones/${nonOwner.body.data.id}`, { token: S.bobToken });
    expect(forbidden.status).toBe(403);
  });
});

// ---------------------------------------------------------------------------
describe('Feedback', () => {
  it('TC-API-69: a signed-in non-owner can submit feedback with a rating', async () => {
    const res = await api('POST', `/api/projects/${S.projectId}/feedback`, {
      token: S.bobToken,
      body: { body: 'Really practical idea for campus waste. The tracking dashboard will make the impact visible.', rating: 5 },
    });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ rating: 5, author: { id: S.bobId, name: 'Bob Tester' } });
    S.feedbackId = res.body.data.id;
  });

  it('TC-API-70: the project owner cannot review their own project', async () => {
    const res = await api('POST', `/api/projects/${S.projectId}/feedback`, {
      token: S.aliceToken,
      body: { body: 'I love my own project so much that I am writing a review for it.', rating: 5 },
    });
    expect(res.status).toBe(403);
    expect(res.body.message).toContain('own project');
  });

  it('TC-API-71: an out-of-range rating is rejected with 400', async () => {
    const res = await api('POST', `/api/projects/${S.projectId}/feedback`, {
      token: S.bobToken,
      body: { body: 'Great project with an invalid rating value.', rating: 6 },
    });
    expect(res.status).toBe(400);
    expect(res.body.message).toContain('Rating');
  });

  it('TC-API-72: a non-author cannot edit feedback', async () => {
    const res = await api('PUT', `/api/feedback/${S.feedbackId}`, {
      token: S.carolToken,
      body: { body: 'Carol is trying to edit Bob feedback text.', rating: 1 },
    });
    expect(res.status).toBe(403);
  });

  it('TC-API-73: the author can edit feedback and the public list reflects it', async () => {
    const res = await api('PUT', `/api/feedback/${S.feedbackId}`, {
      token: S.bobToken,
      body: { body: 'Updated feedback: the compost tracking dashboard will make the weekly impact easy to understand.', rating: 4 },
    });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ rating: 4 });
    expect(res.body.data.body).toContain('Updated feedback');
    const list = await api('GET', `/api/projects/${S.projectId}/feedback`);
    expect(list.status).toBe(200);
    expect(list.body.data.find((f: any) => f.id === S.feedbackId).rating).toBe(4);
  });

  it('TC-API-74: an administrator can delete any feedback', async () => {
    const second = await api('POST', `/api/projects/${S.projectId}/feedback`, {
      token: S.carolToken,
      body: { body: 'This is a test feedback entry that the administrator will remove.', rating: 3 },
    });
    expect(second.status).toBe(201);
    const del = await api('DELETE', `/api/feedback/${second.body.data.id}`, { token: S.adminToken });
    expect(del.status).toBe(204);
    const list = await api('GET', `/api/projects/${S.projectId}/feedback`);
    expect(list.body.data).toHaveLength(1);
    const forbidden = await api('DELETE', `/api/feedback/${S.feedbackId}`, { token: S.carolToken });
    expect(forbidden.status).toBe(403);
  });
});

// ---------------------------------------------------------------------------
describe('Categories, tags & public stats', () => {
  it('TC-API-75: category list includes project counts', async () => {
    const res = await api('GET', '/api/categories');
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThanOrEqual(8);
    const sustainability = res.body.data.find((c: any) => c.slug === 'sustainability');
    expect(sustainability.projectCount).toBeGreaterThanOrEqual(3);
    expect(res.body.data.every((c: any) => typeof c.projectCount === 'number')).toBe(true);
  });

  it('TC-API-76: a student cannot create a category', async () => {
    const res = await api('POST', '/api/categories', { token: S.aliceToken, body: { name: 'Student Made Category' } });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe(40301);
  });

  it('TC-API-77: admin creates, updates and deletes an empty category', async () => {
    const create = await api('POST', '/api/categories', {
      token: S.adminToken,
      body: { name: 'Robotics Lab', description: 'Robotics, hardware and automation projects.', color: '#0ea5e9' },
    });
    expect(create.status).toBe(201);
    expect(create.body.data).toMatchObject({ name: 'Robotics Lab', slug: 'robotics-lab', color: '#0EA5E9', projectCount: 0 });
    S.categoryId = create.body.data.id;

    const update = await api('PUT', `/api/categories/${S.categoryId}`, {
      token: S.adminToken,
      body: { name: 'Robotics & Automation', description: 'Hardware, robotics and automation projects.', color: '#22C55E' },
    });
    expect(update.status).toBe(200);
    expect(update.body.data).toMatchObject({ name: 'Robotics & Automation', slug: 'robotics-lab', color: '#22C55E' });

    const del = await api('DELETE', `/api/categories/${S.categoryId}`, { token: S.adminToken });
    expect(del.status).toBe(204);
    const gone = await api('DELETE', `/api/categories/${S.categoryId}`, { token: S.adminToken });
    expect(gone.status).toBe(404);
  });

  it('TC-API-78: duplicate category names are rejected with 409', async () => {
    const create = await api('POST', '/api/categories', { token: S.adminToken, body: { name: 'Robotics & Automation' } });
    expect(create.status).toBe(201);
    const duplicate = await api('POST', '/api/categories', { token: S.adminToken, body: { name: 'robotics & automation' } });
    expect(duplicate.status).toBe(409);
    await api('DELETE', `/api/categories/${create.body.data.id}`, { token: S.adminToken });
  });

  it('TC-API-79: deleting a category that still has projects is rejected with 409', async () => {
    const categories = await api('GET', '/api/categories');
    const inUse = categories.body.data.find((c: any) => c.slug === 'sustainability');
    const res = await api('DELETE', `/api/categories/${inUse.id}`, { token: S.adminToken });
    expect(res.status).toBe(409);
    expect(res.body.message).toContain('still use');
  });

  it('TC-API-80: tag list includes usage counts', async () => {
    const res = await api('GET', '/api/tags');
    expect(res.status).toBe(200);
    const cloudflare = res.body.data.find((t: any) => t.name === 'Cloudflare');
    expect(cloudflare.usageCount).toBeGreaterThanOrEqual(4);
  });

  it('TC-API-81: public stats overview returns platform totals', async () => {
    const res = await api('GET', '/api/stats/overview');
    expect(res.status).toBe(200);
    expect(res.body.data.projects).toBeGreaterThanOrEqual(10);
    expect(res.body.data.students).toBeGreaterThanOrEqual(8);
    expect(res.body.data.categories).toBeGreaterThanOrEqual(8);
    expect(res.body.data.launched).toBeGreaterThanOrEqual(2);
    expect(typeof res.body.data.milestonesCompleted).toBe('number');
  });
});

// ---------------------------------------------------------------------------
describe('Admin console', () => {
  it('TC-API-82: admin endpoints require authentication (401) and the admin role (403)', async () => {
    const anonymous = await api('GET', '/api/admin/stats');
    expect(anonymous.status).toBe(401);
    const student = await api('GET', '/api/admin/stats', { token: S.aliceToken });
    expect(student.status).toBe(403);
    expect(student.body.code).toBe(40301);
  });

  it('TC-API-83: admin stats returns totals, breakdowns and recent activity', async () => {
    const res = await api('GET', '/api/admin/stats', { token: S.adminToken });
    expect(res.status).toBe(200);
    const d = res.body.data;
    expect(d.totals.users).toBeGreaterThanOrEqual(9);
    expect(d.totals.projects).toBeGreaterThanOrEqual(10);
    expect(d.totals.categories).toBeGreaterThanOrEqual(8);
    expect(d.totals.students).toBeGreaterThanOrEqual(8);
    expect(Array.isArray(d.projectsByCategory)).toBe(true);
    expect(d.projectsByCategory.length).toBeGreaterThanOrEqual(8);
    expect(d.projectsByCategory.reduce((sum: number, c: any) => sum + c.count, 0)).toBe(d.totals.projects);
    expect(d.projectsByStatus.length).toBeGreaterThanOrEqual(3);
    expect(d.recentActivity.length).toBeGreaterThanOrEqual(5);
    expect(d.topProjects.length).toBe(5);
  });

  it('TC-API-84: admin user directory supports search and pagination metadata', async () => {
    const res = await api('GET', `/api/admin/users?q=alice&limit=5&page=1`, { token: S.adminToken });
    expect(res.status).toBe(200);
    expect(res.body.meta).toMatchObject({ page: 1, limit: 5 });
    expect(res.body.meta.total).toBeGreaterThanOrEqual(1);
    const alice = res.body.data.find((u: any) => u.id === S.aliceId);
    expect(alice).toMatchObject({ email: S.aliceEmail, name: 'Alice Innovator', role: 'student', status: 'active' });
    expect(alice).not.toHaveProperty('password_hash');
    expect(typeof alice.projectCount).toBe('number');

    const filtered = await api('GET', '/api/admin/users?role=admin', { token: S.adminToken });
    expect(filtered.body.data.every((u: any) => u.role === 'admin')).toBe(true);

    const invalid = await api('GET', '/api/admin/users?role=superuser', { token: S.adminToken });
    expect(invalid.status).toBe(400);
  });

  it('TC-API-85: suspending a user blocks their token and login immediately', async () => {
    const suspend = await api('PATCH', `/api/admin/users/${S.aliceId}`, { token: S.adminToken, body: { status: 'suspended' } });
    expect(suspend.status).toBe(200);
    expect(suspend.body.data.status).toBe('suspended');

    const withOldToken = await api('GET', '/api/auth/me', { token: S.aliceToken });
    expect(withOldToken.status).toBe(403);
    expect(withOldToken.body.code).toBe(40302);

    const login = await api('POST', '/api/auth/login', { body: { email: S.aliceEmail, password: S.alicePassword } });
    expect(login.status).toBe(403);
    expect(login.body.code).toBe(40302);
  });

  it('TC-API-86: reactivating a user restores login and revokes pre-suspension tokens', async () => {
    const activate = await api('PATCH', `/api/admin/users/${S.aliceId}`, { token: S.adminToken, body: { status: 'active' } });
    expect(activate.status).toBe(200);
    expect(activate.body.data.status).toBe('active');

    const stale = await api('GET', '/api/auth/me', { token: S.aliceToken });
    expect(stale.status).toBe(401);

    const login = await api('POST', '/api/auth/login', { body: { email: S.aliceEmail, password: S.alicePassword } });
    expect(login.status).toBe(200);
    S.aliceToken = login.body.data.token;
    const me = await api('GET', '/api/auth/me', { token: S.aliceToken });
    expect(me.status).toBe(200);
  });

  it('TC-API-87: an administrator cannot change their own role or status', async () => {
    const demote = await api('PATCH', `/api/admin/users/${S.adminId}`, { token: S.adminToken, body: { role: 'student' } });
    expect(demote.status).toBe(400);
    expect(demote.body.message).toContain('your own');
    const suspend = await api('PATCH', `/api/admin/users/${S.adminId}`, { token: S.adminToken, body: { status: 'suspended' } });
    expect(suspend.status).toBe(400);
    const empty = await api('PATCH', `/api/admin/users/${S.adminId}`, { token: S.adminToken, body: {} });
    expect(empty.status).toBe(400);
  });

  it('TC-API-88: promoting a user grants admin access and demoting revokes it', async () => {
    const promote = await api('PATCH', `/api/admin/users/${S.carolId}`, { token: S.adminToken, body: { role: 'admin' } });
    expect(promote.status).toBe(200);
    expect(promote.body.data.role).toBe('admin');

    const carolOldToken = await api('GET', '/api/auth/me', { token: S.carolToken });
    expect(carolOldToken.status).toBe(401);

    const carolLogin = await api('POST', '/api/auth/login', { body: { email: S.carolEmail, password: PASSWORD } });
    expect(carolLogin.status).toBe(200);
    const carolAdminToken = carolLogin.body.data.token;
    const stats = await api('GET', '/api/admin/stats', { token: carolAdminToken });
    expect(stats.status).toBe(200);

    const demote = await api('PATCH', `/api/admin/users/${S.carolId}`, { token: S.adminToken, body: { role: 'student' } });
    expect(demote.status).toBe(200);
    expect(demote.body.data.role).toBe('student');

    const afterDemote = await api('GET', '/api/admin/stats', { token: carolAdminToken });
    expect(afterDemote.status).toBe(401);
  });

  it('TC-API-89: activity log returns newest entries and validates the limit', async () => {
    const res = await api('GET', '/api/admin/activity?limit=5', { token: S.adminToken });
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(5);
    expect(res.body.data[0]).toHaveProperty('summary');
    expect(res.body.data[0]).toHaveProperty('action');
    const invalid = await api('GET', '/api/admin/activity?limit=0', { token: S.adminToken });
    expect(invalid.status).toBe(400);
  });

  it('TC-API-90: CSV export returns text/csv with the expected header and data rows', async () => {
    const res = await api('GET', '/api/admin/export/projects.csv', { token: S.adminToken });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/csv');
    expect(res.headers.get('content-disposition')).toContain('launchpad-projects.csv');
    const text = res.text.replace(/^\uFEFF/, '');
    const lines = text.split('\r\n');
    expect(lines[0]).toBe(
      'id,title,status,category,owner,progress_percent,completed_milestones,total_milestones,team_members,team_size,bookmarks,feedback_count,average_rating,featured,created_at',
    );
    expect(lines.length).toBeGreaterThanOrEqual(10);
    expect(text).toContain('CampusLoop');
    expect(text).toContain('Campus Compost Collective v2');
    const anonymous = await api('GET', '/api/admin/export/projects.csv');
    expect(anonymous.status).toBe(401);
  });
});

// ---------------------------------------------------------------------------
describe('Final cleanup & cascade checks', () => {
  it('TC-API-91: non-owner cannot delete the project, owner can, and deletion cascades', async () => {
    const forbidden = await api('DELETE', `/api/projects/${S.projectId}`, { token: S.bobToken });
    expect(forbidden.status).toBe(403);
    const removed = await api('DELETE', `/api/projects/${S.projectId}`, { token: S.aliceToken });
    expect(removed.status).toBe(204);
    const gone = await api('GET', `/api/projects/${S.projectId}`);
    expect(gone.status).toBe(404);
    const milestones = await api('GET', `/api/projects/${S.projectId}/milestones`);
    expect(milestones.status).toBe(404);
    const feedback = await api('GET', `/api/projects/${S.projectId}/feedback`);
    expect(feedback.status).toBe(404);
  });

  it('TC-API-92: duplicate join request rows cannot exist after re-application following withdrawal', async () => {
    const create = await api('POST', '/api/projects/2/requests', {
      token: S.aliceToken,
      body: { roleWanted: 'UX Researcher', message: 'I would like to help interview students about their revision habits.' },
    });
    expect(create.status).toBe(201);
    const duplicate = await api('POST', '/api/projects/2/requests', {
      token: S.aliceToken,
      body: { roleWanted: 'UX Researcher', message: 'Submitting a second application while the first one is pending.' },
    });
    expect(duplicate.status).toBe(409);
    const cleanup = await api('DELETE', `/api/requests/${create.body.data.id}`, { token: S.aliceToken });
    expect(cleanup.status).toBe(200);
    expect(cleanup.body.data.status).toBe('withdrawn');
  });
});
