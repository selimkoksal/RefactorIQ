import { defineConfig } from '@playwright/test';

/*
 * End-to-end tests run in the locally installed Chrome against the real application:
 * the Web API serves the built user interface and talks to the PostgreSQL TEST database.
 * Scripts/Test.ps1 prepares that instance (port 5081) and passes its address and the
 * throw-away admin password of the run through environment variables.
 */
export default defineConfig({
  testDir: 'e2e',
  outputDir: process.env.E2E_OUTPUT_DIR ?? 'test-results',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  // One worker: the scenarios share one server with a limited number of analysis slots,
  // and a deterministic order makes failures easy to reproduce.
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: true,
  reporter: [['list'], ['json', { outputFile: process.env.E2E_REPORT_FILE ?? 'test-results/report.json' }]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:5081',
    channel: 'chrome',
    locale: 'en-US',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
});
