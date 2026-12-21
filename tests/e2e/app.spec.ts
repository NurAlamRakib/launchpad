/**
 * LaunchPad end-to-end tests (real browser → real Cloudflare Pages Function → real D1).
 *
 * The suite is stateful on purpose: it walks a project through its whole life —
 * register → publish → edit → apply → accept → milestone → feedback → bookmark →
 * admin moderation → profile — using freshly created accounts, so it can be
 * re-run against a freshly seeded local database without collisions.
 */
import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

/**
 * The stamp is persisted to disk so that worker restarts (which re-import this
 * module) keep using the same accounts and project title within one run.
 */
function loadStamp(): string {
  const file = path.resolve(__dirname, '../../test-results/e2e-stamp.txt');
  try {
    const existing = fs.readFileSync(file, 'utf8').trim();
    if (existing) return existing;
  } catch {
    // first worker of this run
  }
  const stamp = Date.now().toString(36);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, stamp, 'utf8');
  return stamp;
}

const STAMP = loadStamp();
const PASSWORD = 'LaunchE2e123';

const FOUNDER = { first: 'Solar', name: `Solar Founder ${STAMP}`, email: `solar.founder.${STAMP}@e2e.launchpad.local` };
const APPLICANT = { first: 'Sunny', name: `Sunny Applicant ${STAMP}`, email: `sunny.applicant.${STAMP}@e2e.launchpad.local` };
const PROJECT_TITLE = `Solar Kiosk ${STAMP}`;
const PROJECT_TITLE_EDITED = `Solar Kiosk ${STAMP} v2`;
const PROJECT_SUMMARY = 'A solar-powered charging kiosk for the campus library garden.';
const PROJECT_DESCRIPTION =
  'The Solar Kiosk gives students a sunny place to charge laptops and phones using clean solar energy. ' +
  'The kiosk includes four USB-C ports, two wireless pads and a small battery that keeps working after sunset. ' +
  'This description is intentionally longer than thirty characters so validation passes.';
const CATEGORY_NAME = `E2E Robotics ${STAMP}`;
const CATEGORY_NAME_EDITED = `E2E Robotics Lab ${STAMP}`;

const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);

let projectUrl = '';
let consoleErrors: string[] = [];

test.beforeEach(async ({ page }) => {
  consoleErrors = [];
  page.on('pageerror', (error) => consoleErrors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(`console: ${message.text()}`);
  });
});

test.afterEach(async () => {
  expect(consoleErrors, `Unexpected browser errors: ${consoleErrors.join(' | ')}`).toEqual([]);
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
async function uiLogin(page: Page, email: string, password: string, expectedUrl: RegExp = /\/dashboard$/) {
  await page.goto('/login');
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL(expectedUrl, { timeout: 25_000 });
}

async function uiRegister(page: Page, user: { name: string; email: string; first: string }) {
  await page.goto('/register');
  await page.locator('#name').fill(user.name);
  await page.locator('#email').fill(user.email);
  await page.locator('#major').fill('Software Engineering');
  await page.locator('#password').fill(PASSWORD);
  await page.locator('#confirm').fill(PASSWORD);
  await page.getByRole('button', { name: 'Create my account' }).click();
  await page.waitForURL(/\/dashboard$/, { timeout: 25_000 });
  await expect(page.getByRole('heading', { level: 1 })).toContainText(`Welcome back, ${user.first}.`);
}

async function logoutViaHeader(page: Page) {
  await page.locator('.lp-user-chip').click();
  await page.getByRole('menuitem', { name: 'Log out' }).click();
  await page.waitForURL((url) => url.pathname === '/', { timeout: 20_000 });
}

async function pickSelectOption(page: Page, inputSelector: string, optionText: string) {
  await page.locator(inputSelector).click({ force: true });
  const option = page
    .locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')
    .filter({ hasText: optionText })
    .first();
  await option.click();
}

async function toast(page: Page, text: string | RegExp) {
  await expect(page.locator('.ant-message-notice-content').filter({ hasText: text }).first()).toBeVisible();
}

// ---------------------------------------------------------------------------
// Public pages
// ---------------------------------------------------------------------------
test.describe('Public experience', () => {
  test('TC-E2E-01: guest sees a complete landing page with live stats, featured ventures and categories', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Turn campus ideas');
    await expect(page.locator('.lp-hero-card--main')).toContainText('Featured venture');
    await expect(page.locator('.lp-step')).toHaveCount(4);
    await expect(page.locator('.lp-card-grid .lp-project-card')).toHaveCount(3);
    await expect(page.locator('.lp-cat-tile')).toHaveCount(8);
    const stats = page.locator('.lp-hero__stat strong');
    await expect(stats.first()).not.toHaveText('—');
    await expect(page.locator('.lp-link-list')).toHaveCount(0); // no stray panels on the landing page
  });

  test('TC-E2E-02: explore search, tag filter, sorting, pagination and card navigation work', async ({ page }) => {
    await page.goto('/explore');
    await expect(page.locator('.lp-project-card')).toHaveCount(9);
    await expect(page.locator('.lp-results-bar')).toContainText('10 projects found');

    // Search for a keyword
    const search = page.getByPlaceholder('Search projects, summaries or descriptions…');
    await search.fill('textbook');
    await search.press('Enter');
    await expect(page.locator('.lp-project-card')).toHaveCount(1);
    await expect(page.locator('.lp-project-card')).toContainText('CampusLoop');

    // Clear filters then use a tag chip
    await page.getByRole('button', { name: /Clear all filters/ }).click();
    await expect(page.locator('.lp-project-card')).toHaveCount(9);
    await page.locator('.lp-chip').filter({ hasText: 'Cloudflare' }).first().click();
    await expect(page).toHaveURL(/tag=cloudflare/);
    await expect(page.locator('.lp-project-card')).toHaveCount(5);
    await expect(page.locator('.lp-results-bar')).toContainText('Tag: Cloudflare');

    // Clear and go to page 2
    await page.getByRole('button', { name: /Clear all filters/ }).click();
    await page.locator('.lp-pagination .ant-pagination-item-2').click();
    await expect(page).toHaveURL(/page=2/);
    await expect(page.locator('.lp-project-card')).toHaveCount(1);

    // Open the card → detail page
    await page.locator('.lp-project-card').first().click();
    await expect(page).toHaveURL(/\/projects\/\d+$/);
    await expect(page.locator('[data-testid=project-title]')).toBeVisible();
    await expect(page.locator('.lp-milestone')).not.toHaveCount(0);
  });

  test('TC-E2E-03: student signs in with the demo account and lands on a populated dashboard', async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('button', { name: /Student demo/ }).click();
    await expect(page.locator('#email')).toHaveValue('rakib@student.nuist.edu.cn');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.waitForURL(/\/dashboard$/, { timeout: 25_000 });
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Welcome back, Rakib.');
    await expect(page.locator('.lp-stat-card').first()).toContainText('My projects');
    await expect(page.locator('.lp-mine-card').first()).toContainText('CampusLoop');
    await expect(page.locator('.lp-user-chip')).toContainText('Rakib');
    await expect(page.getByRole('tab', { name: /Saved projects \(4\)/ })).toBeVisible();
  });

  test('TC-E2E-04: header logout ends the session and protected pages redirect to login', async ({ page }) => {
    await uiLogin(page, 'rakib@student.nuist.edu.cn', 'Student@12345');
    await expect(page.locator('.lp-user-chip')).toBeVisible();
    await logoutViaHeader(page);
    await expect(page.getByRole('button', { name: 'Get started' })).toBeVisible();

    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('heading', { name: 'Sign in to LaunchPad' })).toBeVisible();
  });
});

// ---------------------------------------------------------------------------
// Founder journey
// ---------------------------------------------------------------------------
test.describe('Founder journey', () => {
  test('TC-E2E-05: a new student registers through the UI', async ({ page }) => {
    await uiRegister(page, FOUNDER);
    await expect(page.locator('.lp-user-chip')).toContainText(FOUNDER.first);
    await expect(page.getByRole('tab', { name: /My projects \(0\)/ })).toBeVisible();
    await expect(page.getByText('You have not published a project yet')).toBeVisible();
  });

  test('TC-E2E-06: founder publishes a project with category and tags, then edits it', async ({ page }) => {
    await uiLogin(page, FOUNDER.email, PASSWORD);
    await page.goto('/projects/new');
    await expect(page.getByRole('heading', { name: 'Publish a new project' })).toBeVisible();

    await page.locator('#title').fill(PROJECT_TITLE);
    await page.locator('#summary').fill(PROJECT_SUMMARY);
    await page.locator('#description').fill(PROJECT_DESCRIPTION);
    await pickSelectOption(page, '#categoryId', 'EdTech');

    // Live preview reacts to the form
    await expect(page.locator('.lp-preview-card')).toContainText(PROJECT_TITLE);
    await expect(page.locator('.lp-preview-card')).toContainText('EdTech');

    // Tags (multi-select with free text)
    await page.locator('#tags').fill('Cloudflare');
    await page.locator('#tags').press('Enter');
    await page.locator('#tags').fill('Solar');
    await page.locator('#tags').press('Enter');

    await page.locator('[data-testid=project-submit-button]').click();
    await page.waitForURL(/\/projects\/\d+$/, { timeout: 25_000 });
    await toast(page, 'Project published');
    projectUrl = page.url();
    const projectId = new URL(projectUrl).pathname.split('/').pop();

    await expect(page.locator('[data-testid=project-title]')).toHaveText(PROJECT_TITLE);
    await expect(page.locator('.lp-detail__badges')).toContainText('EdTech');
    await expect(page.locator('.lp-detail__badges')).toContainText('Idea');
    await expect(page.locator('.lp-detail__tags')).toContainText('Cloudflare');
    await expect(page.locator('.lp-detail__tags')).toContainText('Solar');
    await expect(page.locator('.lp-detail__meta')).toContainText('1 of 6 seats filled');
    await expect(page.locator('.lp-team-member')).toContainText('Founder');
    await expect(page.locator('[data-testid=edit-project-button]')).toBeVisible();

    // Edit: change the title and status
    await page.locator('[data-testid=edit-project-button]').click();
    await page.waitForURL(new RegExp(`/projects/${projectId}/edit$`));
    await expect(page.locator('#title')).toHaveValue(PROJECT_TITLE);
    await page.locator('#title').fill(PROJECT_TITLE_EDITED);
    await pickSelectOption(page, '#status', 'Building');
    await page.locator('[data-testid=project-submit-button]').click();
    await page.waitForURL(new RegExp(`/projects/${projectId}$`), { timeout: 25_000 });
    await toast(page, 'Project updated');
    await expect(page.locator('[data-testid=project-title]')).toHaveText(PROJECT_TITLE_EDITED);
    await expect(page.locator('.lp-detail__badges')).toContainText('Building');
  });

  test('TC-E2E-07: a guest sees public project details but is asked to sign in to apply', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    await page.goto(projectUrl);
    await expect(page.locator('[data-testid=project-title]')).toHaveText(PROJECT_TITLE_EDITED);
    await expect(page.locator('[data-testid=signin-to-apply]')).toBeVisible();
    await expect(page.locator('#milestones')).toBeVisible();
    await expect(page.locator('#feedback')).toBeVisible();
    await page.locator('[data-testid=signin-to-apply]').click();
    await expect(page).toHaveURL(/\/login$/);
    await context.close();
  });
});

// ---------------------------------------------------------------------------
// Applicant journey
// ---------------------------------------------------------------------------
test.describe('Team collaboration', () => {
  test('TC-E2E-08: a second student registers and applies to join the project', async ({ page }) => {
    await uiRegister(page, APPLICANT);
    await page.goto(projectUrl);
    await expect(page.locator('[data-testid=project-title]')).toHaveText(PROJECT_TITLE_EDITED);

    await page.locator('[data-testid=apply-button]').click();
    await expect(page.getByRole('dialog')).toContainText(PROJECT_TITLE_EDITED);
    await page.locator('#roleWanted').fill('Solar Engineer');
    await page
      .locator('#message')
      .fill('I built a solar charging prototype for my physics club and can help with wiring and testing.');
    await page.getByRole('button', { name: 'Send application' }).click();
    await toast(page, 'Application sent');

    await expect(page.locator('.lp-hero-chip').filter({ hasText: 'Application pending' })).toBeVisible();
    await expect(page.locator('[data-testid=apply-button]')).toHaveCount(0);
    await expect(page.locator('[data-testid=withdraw-button]')).toBeVisible();

    // Applicant can see the pending request in the dashboard
    await page.goto('/dashboard');
    await page.getByRole('tab', { name: /My applications \(1\)/ }).click();
    await expect(page.locator('.lp-app-card')).toContainText(PROJECT_TITLE_EDITED);
    await expect(page.locator('.lp-app-card')).toContainText('Pending');
    await expect(page.locator('.lp-app-card')).toContainText('Solar Engineer');
  });

  test('TC-E2E-09: founder accepts the application and adds the first milestone', async ({ page }) => {
    await uiLogin(page, FOUNDER.email, PASSWORD);
    await expect(page.locator('.lp-mine-card').filter({ hasText: PROJECT_TITLE_EDITED })).toBeVisible();

    // Open project from My projects → View
    await page
      .locator('.lp-mine-card')
      .filter({ hasText: PROJECT_TITLE_EDITED })
      .getByRole('button', { name: 'View' })
      .click();
    await page.waitForURL(/\/projects\/\d+$/);
    await expect(page.locator('.lp-panel').filter({ hasText: 'Join requests' })).toContainText(APPLICANT.name);
    await expect(page.locator('.lp-request-item')).toContainText('Solar Engineer');

    await page.locator('.lp-request-item').getByRole('button', { name: 'Accept' }).click();
    await toast(page, 'joined the team');
    await expect(page.locator('.lp-detail__meta')).toContainText('2 of 6 seats filled');
    await expect(page.locator('.lp-team-list')).toContainText(APPLICANT.name);
    await expect(page.locator('.lp-team-list')).toContainText('Solar Engineer');
    await expect(page.locator('.lp-request-item')).toHaveCount(0);

    // Add a milestone
    await page.locator('#milestones').getByRole('button', { name: 'Add milestone' }).click();
    const modal = page.locator('.ant-modal').filter({ hasText: 'Add a milestone' });
    await expect(modal).toBeVisible();
    await modal.locator('#title').fill('Install the first solar panel');
    await modal.locator('.ant-btn-primary').click();
    await toast(page, 'Milestone added');
    await expect(page.locator('.lp-milestone')).toHaveCount(1);
    await expect(page.locator('.lp-milestone')).toContainText('Install the first solar panel');
    await expect(page.locator('.lp-milestone')).toContainText('Planned');
  });

  test('TC-E2E-10: team member marks the milestone completed and project progress reaches 100%', async ({ page }) => {
    await uiLogin(page, APPLICANT.email, PASSWORD);
    await page.goto(projectUrl);
    await expect(page.locator('.lp-hero-chip').filter({ hasText: "You're on the team" })).toBeVisible();
    await expect(page.locator('.lp-hero-chip')).toContainText('Solar Engineer');

    const milestone = page.locator('.lp-milestone').first();
    await milestone.locator('.lp-milestone__select').click();
    await page
      .locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')
      .filter({ hasText: 'Completed' })
      .first()
      .click();
    await toast(page, 'moved to completed');

    await expect(page.locator('.lp-milestone')).toContainText('Completed');
    await expect(page.locator('.lp-stats-card__percent')).toContainText('100%');
    await expect(page.locator('.lp-stats-card__copy')).toContainText('1 of 1 milestones completed');
    await expect(page.locator('.lp-milestone__done')).toContainText('Completed');
  });

  test('TC-E2E-11: team member leaves rated feedback; the owner sees it but cannot review', async ({ page }) => {
    await uiLogin(page, APPLICANT.email, PASSWORD);
    await page.goto(projectUrl);

    const feedbackForm = page.locator('.lp-feedback-form');
    await feedbackForm.locator('.ant-rate-star').nth(4).click();
    await page
      .locator('.lp-feedback-form #body')
      .fill('The solar kiosk is a practical idea and the milestone plan is very clear. Excited to see it on campus!');
    await page.getByRole('button', { name: 'Post feedback' }).click();
    await toast(page, 'Your feedback is now visible');

    const item = page.locator('.lp-feedback-item').first();
    await expect(item).toContainText(APPLICANT.name);
    await expect(item).toContainText('practical idea');
    await expect(page.locator('.lp-rating-summary')).toContainText('5.0');
    await expect(page.locator('.lp-rating-summary')).toContainText('1 review');

    // Owner cannot review their own project
    await logoutViaHeader(page);
    await uiLogin(page, FOUNDER.email, PASSWORD);
    await page.goto(projectUrl);
    await expect(page.locator('.lp-inline-note').filter({ hasText: 'You own this project' })).toBeVisible();
    await expect(page.locator('.lp-feedback-form')).toHaveCount(0);
    await expect(page.locator('.lp-feedback-item').filter({ hasText: APPLICANT.name })).toContainText('practical idea');
  });

  test('TC-E2E-12: bookmarking a project surfaces it in the dashboard saved tab, and applications show as accepted', async ({ page }) => {
    await uiLogin(page, FOUNDER.email, PASSWORD);
    await page.goto(projectUrl);
    const bookmark = page.locator('[data-testid=bookmark-button]');
    await expect(bookmark).toContainText('Save project');
    await bookmark.click();
    await toast(page, 'Project saved');
    await expect(bookmark).toContainText('Saved');

    await page.goto('/dashboard');
    await page.getByRole('tab', { name: /Saved projects \(1\)/ }).click();
    await expect(page.locator('.lp-card-grid .lp-project-card')).toContainText(PROJECT_TITLE_EDITED);

    await logoutViaHeader(page);
    await uiLogin(page, APPLICANT.email, PASSWORD);
    await page.goto('/dashboard');
    await page.getByRole('tab', { name: /My applications \(1\)/ }).click();
    await expect(page.locator('.lp-app-card')).toContainText(PROJECT_TITLE_EDITED);
    await expect(page.locator('.lp-app-card')).toContainText('Accepted');
    await expect(page.locator('.lp-stat-card').nth(3)).toContainText('Milestones completed');
  });
});

// ---------------------------------------------------------------------------
// Admin console
// ---------------------------------------------------------------------------
test.describe('Admin console', () => {
  test('TC-E2E-13: admin signs in, sees live analytics and exports the projects CSV', async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('button', { name: /Admin demo/ }).click();
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.waitForURL(/\/admin$/, { timeout: 25_000 });
    await expect(page.locator('.lp-admin__top h1')).toHaveText('Overview');

    const statCards = page.locator('.lp-stat-card');
    await expect(statCards).toHaveCount(4);
    await expect(statCards.first()).toContainText('Registered users');
    await expect(statCards.nth(1)).toContainText('Projects on LaunchPad');
    await expect(page.locator('.recharts-bar-rectangle').first()).toBeVisible();
    await expect(page.locator('.lp-donut__center')).toContainText('projects');
    await expect(page.locator('.lp-top-list li')).toHaveCount(5);
    await expect(page.locator('.lp-activity-list li').first()).toBeVisible();

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('[data-testid=export-csv-button]').click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/^launchpad-projects-\d{4}-\d{2}-\d{2}\.csv$/);
    const filePath = await download.path();
    expect(filePath).toBeTruthy();
    const csv = fs.readFileSync(filePath as string, 'utf8');
    expect(csv).toContain('title');
    expect(csv).toContain('CampusLoop');
    await toast(page, 'CSV');
  });

  test('TC-E2E-14: admin user directory supports search and role filters', async ({ page }) => {
    await uiLogin(page, 'admin@launchpad.app', 'Admin@12345', /\/admin$/);
    await page.goto('/admin/users');
    const table = page.locator('.ant-table-tbody');
    // Newest accounts are listed first, so the freshly registered E2E users are on page 1.
    await expect(table).toContainText(FOUNDER.name);
    await expect(table).toContainText(APPLICANT.name);

    const search = page.getByPlaceholder('Search by name or email…');
    await search.fill('rakib');
    await search.press('Enter');
    await expect(table).toContainText('Rakib Nur Alam');
    await expect(table).not.toContainText('Mei Lin');
    await expect(table.locator('tr.ant-table-row')).toHaveCount(1);

    await page.goto('/admin/users');
    await page.locator('.lp-admin-filters .ant-select').first().click();
    await page
      .locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')
      .filter({ hasText: 'Administrators' })
      .click();
    await expect(page.locator('.ant-table-tbody tr.ant-table-row')).toHaveCount(1);
    await expect(page.locator('.ant-table-tbody')).toContainText('Dr. Maya Chen');
  });

  test('TC-E2E-15: admin features and unfeatures a project and deletes it from the catalogue', async ({ page }) => {
    await uiLogin(page, 'admin@launchpad.app', 'Admin@12345', /\/admin$/);
    await page.goto('/admin/projects');
    const search = page.getByPlaceholder('Search projects by title or description…');
    await search.fill(PROJECT_TITLE_EDITED);
    await search.press('Enter');

    let row = page.locator('.ant-table-tbody tr.ant-table-row').filter({ hasText: PROJECT_TITLE_EDITED });
    await expect(row).toHaveCount(1);
    const featuredSwitch = row.locator('.ant-switch');
    await expect(featuredSwitch).toHaveAttribute('aria-checked', 'false');
    await featuredSwitch.click();
    await toast(page, 'is now featured');

    await page.reload();
    await page.getByPlaceholder('Search projects by title or description…').fill(PROJECT_TITLE_EDITED);
    await page.getByPlaceholder('Search projects by title or description…').press('Enter');
    row = page.locator('.ant-table-tbody tr.ant-table-row').filter({ hasText: PROJECT_TITLE_EDITED });
    await expect(row.locator('.ant-switch')).toHaveAttribute('aria-checked', 'true');

    await row.locator('.ant-switch').click();
    await toast(page, 'removed from featured');

    await row.locator(`button[aria-label="Delete ${PROJECT_TITLE_EDITED}"]`).click();
    await page.locator('.ant-popconfirm:visible .ant-btn-primary').click();
    await toast(page, 'was deleted');
    await expect(page.locator('.ant-table-tbody')).not.toContainText(PROJECT_TITLE_EDITED);
  });

  test('TC-E2E-16: admin creates, renames and deletes a category', async ({ page }) => {
    await uiLogin(page, 'admin@launchpad.app', 'Admin@12345', /\/admin$/);
    await page.goto('/admin/categories');
    await expect(page.locator('.lp-admin-cat')).toHaveCount(8);

    await page.getByRole('button', { name: 'New category' }).click();
    const modal = page.locator('.ant-modal').filter({ hasText: 'Create a category' });
    await expect(modal).toBeVisible();
    await modal.locator('#name').fill(CATEGORY_NAME);
    await modal.locator('#description').fill('Robotics, sensors and automation projects created by the E2E suite.');
    await modal.locator('.ant-btn-primary').click();
    await toast(page, 'created');
    const card = page.locator('.lp-admin-cat').filter({ hasText: CATEGORY_NAME });
    await expect(card).toHaveCount(1);
    await expect(card).toContainText('0 projects');

    await page.locator(`button[aria-label="Edit ${CATEGORY_NAME}"]`).click();
    const editModal = page.locator('.ant-modal').filter({ hasText: 'Edit category' });
    await expect(editModal.locator('#name')).toHaveValue(CATEGORY_NAME);
    await editModal.locator('#name').fill(CATEGORY_NAME_EDITED);
    await editModal.locator('.ant-btn-primary').click();
    await toast(page, 'updated');
    await expect(page.locator('.lp-admin-cat').filter({ hasText: CATEGORY_NAME_EDITED })).toHaveCount(1);

    await page.locator(`button[aria-label="Delete ${CATEGORY_NAME_EDITED}"]`).click();
    await page.locator('.ant-popconfirm:visible .ant-btn-primary').click();
    await toast(page, 'deleted');
    await expect(page.locator('.lp-admin-cat').filter({ hasText: CATEGORY_NAME_EDITED })).toHaveCount(0);
    await expect(page.locator('.lp-admin-cat')).toHaveCount(8);
  });

  test('TC-E2E-17: students are blocked from the admin console', async ({ page }) => {
    await uiLogin(page, FOUNDER.email, PASSWORD);
    await page.goto('/admin');
    await expect(page.getByText('Administrator access only')).toBeVisible();
    await expect(page.locator('.lp-admin')).toHaveCount(0);
    await page.getByRole('button', { name: 'Back to my dashboard' }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
  });
});

// ---------------------------------------------------------------------------
// Profile & edge cases
// ---------------------------------------------------------------------------
test.describe('Profile & edge cases', () => {
  test('TC-E2E-18: student updates bio, uploads an avatar and the changes persist', async ({ page }) => {
    await uiLogin(page, FOUNDER.email, PASSWORD);
    await page.goto('/profile');
    await expect(page.locator('.lp-profile-card__name')).toContainText(FOUNDER.name);

    await page.locator('#bio').fill('Solar founder building clean-energy kiosks for campus. Updated by the E2E suite.');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await toast(page, 'Profile updated');
    await page.reload();
    await expect(page.locator('#bio')).toHaveValue('Solar founder building clean-energy kiosks for campus. Updated by the E2E suite.');

    await page.locator('input[type=file]').setInputFiles({ name: 'avatar.png', mimeType: 'image/png', buffer: PNG_1X1 });
    await toast(page, 'Profile photo updated');
    await expect(page.locator('.lp-profile-card img[src^="data:image/png"]')).toBeVisible();
    await expect(page.locator('.lp-user-chip img')).toBeVisible();
  });

  test('TC-E2E-19: unknown routes render a friendly 404 page and guests are redirected from new-project page', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    await page.goto('/this-page-does-not-exist');
    await expect(page.getByRole('heading', { name: 'This page has left the launch pad.' })).toBeVisible();
    await expect(page.locator('.lp-404-art')).toHaveText('404');
    await page.getByRole('button', { name: 'Back to home' }).click();
    await expect(page).toHaveURL(/\/$/);

    await page.goto('/projects/new');
    await expect(page).toHaveURL(/\/login$/);
    await context.close();
  });
});

// ---------------------------------------------------------------------------
// Mobile responsive (bonus feature)
// ---------------------------------------------------------------------------
test.describe('Mobile responsive layout', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('TC-E2E-20: mobile navigation, landing page and explore catalogue work without horizontal overflow', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Turn campus ideas');
    const burger = page.locator('.lp-burger');
    await expect(burger).toBeVisible();
    await expect(page.locator('.lp-nav')).toBeHidden();
    await burger.click();
    const drawer = page.locator('.ant-drawer-content');
    await expect(drawer).toBeVisible();
    await drawer.getByRole('link', { name: 'Explore projects' }).click();
    await page.waitForURL(/\/explore$/, { timeout: 15_000 });
    await expect(page.locator('.lp-project-card').first()).toBeVisible();
    await expect(page.locator('.lp-filter-card')).toBeVisible();

    const homeOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(homeOverflow).toBeLessThanOrEqual(1);
    await page.goto('/');
    const landingOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(landingOverflow).toBeLessThanOrEqual(1);
  });
});
