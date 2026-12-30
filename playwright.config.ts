import { defineConfig } from '@playwright/test'

const base = process.env.HBZ_URL ?? 'http://localhost:3000'
// The restaurant opens at fixed hours of the local clock. The browser gets a time zone where it is about 19:00 now,
// so these tests pass at any time of day. (Etc/GMT-3 means three hours ahead of UTC.)
let ahead = 19 - new Date().getUTCHours()
if (ahead < -11) ahead += 24
if (ahead > 12) ahead -= 24
const timezoneId = `Etc/GMT${ahead > 0 ? '-' : '+'}${Math.abs(ahead)}`

/** Every window opens through one address, because one address means one shared fake restaurant. */
export default defineConfig({
  testDir: 'tests/e2e',
  outputDir: 'node_modules/.cache/e2e',
  fullyParallel: true,
  // A browser per test needs much memory, so one at a time on your own computer.
  workers: process.env.CI ? 2 : 1,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  forbidOnly: !!process.env.CI,
  // On GitHub each failure also stands on the page of the run, with its reason.
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: { baseURL: base, channel: 'chrome', locale: 'en-GB', timezoneId, viewport: { width: 390, height: 844 }, actionTimeout: 10_000, navigationTimeout: 60_000, trace: process.env.CI ? 'retain-on-failure' : 'off', screenshot: 'only-on-failure' },
  // On your own computer, start `pnpm dev` yourself first. Starting it from here can make pnpm install packages unasked.
  ...(process.env.CI ? { webServer: [
    { command: 'pnpm --filter @hbz/table run dev', url: 'http://localhost:3002/t/habibi-1', timeout: 180_000 },
    { command: 'pnpm --filter @hbz/dashboard run dev', url: `${base}/dashboard`, timeout: 180_000 },
  ] } : {}),
})
