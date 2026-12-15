import { defineConfig, devices } from '@playwright/test';

/**
 * Web-E2E-Tests (README, Abschnitt 12 „Tests“): echte App im Browser gegen das echte Backend
 * (Development-Modus mit SQLite). Erwartet einen Web-Build in dist-e2e, gebaut mit
 * EXPO_PUBLIC_API_URL=http://localhost:4173, und ein laufendes Backend auf Port 5080.
 */
export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never', outputFolder: 'e2e-report' }]] : 'list',
  use: {
    baseURL: 'http://localhost:4173',
    locale: 'de-DE',
    timezoneId: 'Europe/Berlin',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: 'node e2e/serve.mjs dist-e2e 4173',
    url: 'http://localhost:4173/health/live',
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
    env: { BACKEND_URL: process.env.BACKEND_URL ?? 'http://127.0.0.1:5080' },
  },
});
