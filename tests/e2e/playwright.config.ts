import { defineConfig } from '@playwright/test';
import path from 'node:path';

/**
 * E2E configuration — runs against the live local Cloudflare Pages dev server.
 *   npm run dev:api   (after `npm run db:reset:local`)
 *   npm run test:e2e
 */
export default defineConfig({
  testDir: __dirname,
  testMatch: /.*\.spec\.ts/,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: [
    ['list'],
    ['json', { outputFile: path.resolve(__dirname, '../../test-results/e2e-results.json') }],
    ['html', { outputFolder: path.resolve(__dirname, '../../playwright-report'), open: 'never' }],
  ],
  globalSetup: path.resolve(__dirname, 'global-setup.ts'),
  outputDir: path.resolve(__dirname, 'artifacts'),
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://127.0.0.1:8788',
    channel: 'chrome',
    headless: true,
    viewport: { width: 1440, height: 900 },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
  },
});
