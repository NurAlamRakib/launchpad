import fs from 'node:fs';
import path from 'node:path';

/**
 * Runs once per Playwright invocation (not on worker restarts).
 * Clears the shared test stamp so every fresh run creates unique accounts.
 */
export default async function globalSetup() {
  const stampFile = path.resolve(__dirname, '../../test-results/e2e-stamp.txt');
  fs.rmSync(stampFile, { force: true });
}
