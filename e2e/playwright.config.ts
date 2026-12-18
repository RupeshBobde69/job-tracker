import { defineConfig, devices } from '@playwright/test';

const DATABASE_URL = process.env.DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/jobtracker_e2e';

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://localhost:3001',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'npm --prefix ../server start',
      url: 'http://localhost:3000/health',
      env: { DATABASE_URL, PORT: '3000' },
      reuseExistingServer: !process.env.CI,
    },
    {
      command: 'npm --prefix ../web run build && npm --prefix ../web start',
      url: 'http://localhost:3001',
      timeout: 180_000,
      reuseExistingServer: !process.env.CI,
    },
  ],
});
