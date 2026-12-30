import { defineConfig } from '@playwright/test'
import shared from '../../playwright.config.ts'
import { SITE } from './places.ts'

/** pnpm e2e:server : the staff pages on a real server with a real database. tests/e2e has the many small things; here are the few ways that must never break. */
export default defineConfig({
  ...shared,
  testDir: '.',
  outputDir: '../../node_modules/.cache/e2e-server/results',
  // One restaurant for all tests, so one after the other.
  fullyParallel: false,
  workers: 1,
  use: { ...shared.use, baseURL: SITE, timezoneId: 'Asia/Beirut', viewport: { width: 1280, height: 900 } },
  // Always its own: a server that is running already has somebody's work in it.
  webServer: { command: 'node up.ts', cwd: import.meta.dirname, url: `${SITE}/dashboard`, reuseExistingServer: false, timeout: 180_000, stdout: 'pipe' },
})
