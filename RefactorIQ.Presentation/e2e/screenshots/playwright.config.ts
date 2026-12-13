import { defineConfig } from '@playwright/test';
import baseConfig from '../../playwright.config.ts';

/*
 * Not a test suite: takes the screenshots of the real application that the documentation and the
 * presentation use. Run it through the test script so that a prepared instance is available:
 *   Scripts\Test.ps1 -SkipBackend -SkipFrontend -E2EArguments "--config e2e/screenshots/playwright.config.ts"
 */
export default defineConfig({
  ...baseConfig,
  testDir: '.',
  testMatch: '*.shots.ts',
  timeout: 180_000,
  use: {
    ...baseConfig.use,
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 2,
    trace: 'off',
  },
});
