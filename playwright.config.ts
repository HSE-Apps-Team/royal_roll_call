import { defineConfig, devices } from "@playwright/test";
import dotenv from "dotenv";

// End-to-end tests for Royal Roll Call (e2e/). They run against a production build on port 3100
// with DEV_MODE on, so there is no sign-in: /student, /staff and /admin act as the dev accounts
// in src/lib/auth/devAccounts.ts. Tests make their own clubs (named "PW ...") in the database
// from .env, and e2e/global-setup.ts deletes them before and after each run.
//
//   npm run test:e2e            build, start and run everything
//   npm run test:e2e:ui         Playwright's UI mode
//   E2E_SKIP_BUILD=1 ...        reuse the last build (after changing only tests)

dotenv.config({ path: ".env", quiet: true });

const PORT = 3100;

export default defineConfig({
  testDir: "./e2e",
  outputDir: "./test-results",
  globalSetup: "./e2e/global-setup.ts",
  globalTeardown: "./e2e/global-teardown.ts",
  // Each test file works in its own clubs, so files can run side by side
  fullyParallel: false,
  workers: 3,
  retries: 0,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
    actionTimeout: 15_000,
    navigationTimeout: 45_000,
    acceptDownloads: true,
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1400, height: 900 } }, testIgnore: /mobile\.spec\.ts/ },
    { name: "phone", use: { ...devices["Pixel 7"] }, testMatch: /mobile\.spec\.ts/ },
  ],
  webServer: {
    command: process.env.E2E_SKIP_BUILD ? `npx next start -p ${PORT}` : `npx next build && npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 600_000,
    stdout: "pipe",
    env: {
      DEV_MODE: "true",
      // Never email anyone from a test run; invite links go to the server log instead
      EMAIL_SENDING: "off",
      APP_URL: `http://localhost:${PORT}`,
    },
  },
});
