import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { testIds } from '../../src/app/testIds.ts';
import { adminPassword, login, logout, newAccount, register } from '../support/app.ts';

/*
 * Walks through the real application with the sample files of the repository and saves one
 * picture per screen. Nothing is mocked: every picture shows what the backend really returned.
 */

const repositoryRoot = path.resolve(import.meta.dirname, '..', '..', '..');
const outputDirectory = process.env.E2E_SCREENSHOT_DIR ?? path.join(repositoryRoot, 'Documentation', 'screenshots');
const analyzer = testIds.analyzer;

async function shot(page: Page, name: string): Promise<void> {
  // Notifications would cover part of the screen: close them first.
  const dismissButtons = page.getByTestId(testIds.ui.toastDismiss);
  for (let remaining = await dismissButtons.count(); remaining > 0; remaining -= 1) {
    await dismissButtons.first().click();
  }
  await page.mouse.move(0, 0);
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(outputDirectory, `${name}.png`) });
}

async function analyzeSampleFile(page: Page, fileName: string): Promise<void> {
  const content = await readFile(path.join(repositoryRoot, 'Samples', fileName));
  if (/\/analyzer\/\d+$/.test(new URL(page.url()).pathname)) {
    // A stored analysis is open: "New analysis" returns to an empty draft.
    await page.getByTestId(analyzer.newButton).click();
  } else {
    await page.getByTestId(testIds.nav.analyzer).click();
  }
  await page.waitForURL(/\/analyzer$/);
  await page.getByTestId(analyzer.fileUpload).setInputFiles({ name: fileName, mimeType: 'text/plain', buffer: content });
  await expect(page.getByTestId(analyzer.fileNameInput)).toHaveValue(fileName);
}

async function runAnalysis(page: Page): Promise<void> {
  await page.getByTestId(analyzer.analyzeButton).click();
  await page.waitForURL(/\/analyzer\/\d+$/);
  await expect(page.getByTestId(analyzer.summary)).toBeVisible();
}

async function switchLanguage(page: Page, code: 'en' | 'tr'): Promise<void> {
  await page.getByTestId(testIds.languageSwitcher.option(code)).click();
  await expect(page.locator('html')).toHaveAttribute('lang', code);
}

test('screenshots of every screen', async ({ page }) => {
  await mkdir(outputDirectory, { recursive: true });

  await page.goto('/login');
  await expect(page.getByTestId(testIds.pages.login)).toBeVisible();
  await shot(page, '01-login-en');

  await register(page, newAccount('demo'));
  await shot(page, '02-dashboard-empty-en');

  // ---- the main flow with the combined sample
  await analyzeSampleFile(page, 'CombinedSmellsExample.cs');
  await expect(page.getByTestId(analyzer.editor)).toContainText('class');
  await shot(page, '03-analyzer-source-en');

  await runAnalysis(page);
  await shot(page, '04-analyzer-findings-en');

  await page.getByTestId(analyzer.previewButton).click();
  await expect(page.getByTestId(testIds.preview.diff)).toBeVisible();
  await expect(page.getByTestId(testIds.preview.validation)).toBeVisible();
  await shot(page, '05-preview-diff-en');
  await page.getByTestId(testIds.preview.validation).scrollIntoViewIfNeeded();
  await shot(page, '05b-preview-validation-en');
  await page.getByTestId(testIds.layout.pageTitle).scrollIntoViewIfNeeded();

  await page.getByTestId(testIds.preview.applyButton).click();
  await page.waitForURL(/\/analyzer\/\d+$/);
  await expect(page.getByTestId(analyzer.result)).toBeVisible();
  await shot(page, '06-analyzer-applied-en');

  await page.getByTestId(analyzer.applyAllButton).click();
  await expect(page.getByTestId(testIds.ui.toast('info'))).toBeVisible();
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(outputDirectory, '07-second-apply-no-changes-en.png') });

  // ---- fixes that are refused, and smells that are only suggested
  await analyzeSampleFile(page, 'UnsafeRefactoringExample.cs');
  await runAnalysis(page);
  await shot(page, '08-unsafe-fixes-refused-en');

  await analyzeSampleFile(page, 'InvalidSyntaxExample.cs');
  await runAnalysis(page);
  await shot(page, '09-invalid-syntax-en');

  await analyzeSampleFile(page, 'DeepNestingExample.cs');
  await runAnalysis(page);

  // ---- the other screens
  await page.getByTestId(testIds.nav.history).click();
  await expect(page.getByTestId(testIds.history.table)).toBeVisible();
  await shot(page, '10-history-en');

  await page.getByTestId(testIds.nav.rules).click();
  await expect(page.getByTestId(testIds.rules.card('RF001'))).toBeVisible();
  await shot(page, '11-rule-catalog-en');

  await page.getByTestId(testIds.nav.dashboard).click();
  await expect(page.getByTestId(testIds.dashboard.stats)).toBeVisible();
  await shot(page, '12-dashboard-en');

  // ---- the same application in Turkish
  await switchLanguage(page, 'tr');
  await shot(page, '13-dashboard-tr');
  await page.getByTestId(testIds.nav.history).click();
  await expect(page.getByTestId(testIds.history.table)).toBeVisible();
  await page.getByTestId(testIds.history.table).locator('tbody tr a').last().click();
  await expect(page.getByTestId(analyzer.summary)).toBeVisible();
  await shot(page, '14-analyzer-applied-tr');
  await page.getByTestId(testIds.nav.rules).click();
  await expect(page.getByTestId(testIds.rules.card('RF001'))).toBeVisible();
  await shot(page, '15-rule-catalog-tr');
  await switchLanguage(page, 'en');
  await logout(page);

  // ---- administrator
  await login(page, 'admin', adminPassword());
  await expect(page.getByTestId(testIds.layout.shell)).toBeVisible();
  await page.getByTestId(testIds.nav.adminLogs).click();
  await expect(page.getByTestId(testIds.adminLogs.table)).toBeVisible();
  await shot(page, '16-admin-logs-en');

  await page.goto('/swagger/index.html');
  await expect(page.locator('.opblock-tag-section').first()).toBeVisible();
  await shot(page, '17-swagger');
});
