import { defineConfig, devices } from '@playwright/test'

// The account tests need a Postgres database they can write to: see README.md.
// Without one, the app runs without accounts and those tests are left out.
const database = process.env.TEST_DATABASE_URL ?? ''
const accountTests = /accounts/

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  retries: 0,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:8080',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] }, testIgnore: database ? /mobile/ : [/mobile/, accountTests] },
    { name: 'mobile-chrome', use: { ...devices['Pixel 7'] }, testMatch: /mobile/ },
    { name: 'mobile-safari', use: { ...devices['iPhone 14'] }, testMatch: /mobile/ },
  ],
  webServer: [
    {
      command: database ? 'npm run migrate && npm run dev' : 'npm run dev',
      url: 'http://localhost:8080',
      // A server that is already running might be using a real database.
      reuseExistingServer: !process.env.CI && !database,
      timeout: 120000,
      env: {
        DATABASE_URL: database,
        BETTER_AUTH_SECRET: 'only-for-tests-7f3c9a1e5b8d2046c2d8e0b4',
        RESEND_API_KEY: 'test',
        RESEND_URL: 'http://127.0.0.1:8099/emails',
        ANTHROPIC_API_KEY: 'test',
        ANTHROPIC_BASE_URL: 'http://127.0.0.1:8098',
        AI_DAILY_LIMIT: '100000',
      },
    },
    ...(database ? [
      { command: 'node tests/mailbox.js', url: 'http://127.0.0.1:8099' },
      { command: 'node tests/ai.js', url: 'http://127.0.0.1:8098' },
    ] : []),
  ],
})
