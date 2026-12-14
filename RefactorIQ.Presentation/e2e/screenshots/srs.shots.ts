import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { testIds } from '../../src/app/testIds.ts';
import { adminPassword, login, logout, newAccount, register } from '../support/app.ts';

/*
 * Takes the figures of the Software Requirements Specification (Documentation/SRS/Screenshots).
 * Like app.shots.ts it drives the real application and mocks nothing. Run only this file with:
 *   Scripts\Test.ps1 -SkipBackend -SkipFrontend -E2EArguments "--config e2e/screenshots/playwright.config.ts srs.shots"
 */

const repositoryRoot = path.resolve(import.meta.dirname, '..', '..', '..');
const outputDirectory = path.join(repositoryRoot, 'Documentation', 'SRS', 'Screenshots');
const analyzer = testIds.analyzer;

async function settle(page: Page): Promise<void> {
  await page.mouse.move(0, 0);
  await page.waitForTimeout(450);
}

async function dismissToasts(page: Page): Promise<void> {
  const dismissButtons = page.getByTestId(testIds.ui.toastDismiss);
  for (let remaining = await dismissButtons.count(); remaining > 0; remaining -= 1) {
    await dismissButtons.first().click();
  }
}

/** A picture of the visible screen; notifications are closed first unless they are the subject. */
async function shot(page: Page, name: string, keepToasts = false): Promise<void> {
  if (!keepToasts) {
    await dismissToasts(page);
  }
  await settle(page);
  await page.screenshot({ path: path.join(outputDirectory, `${name}.png`) });
}

/** A picture of one element only, for details that are small on a whole screen. */
async function elementShot(page: Page, element: Locator, name: string): Promise<void> {
  await dismissToasts(page);
  await element.scrollIntoViewIfNeeded();
  await settle(page);
  await element.screenshot({ path: path.join(outputDirectory, `${name}.png`) });
}

async function top(page: Page): Promise<void> {
  await page.getByTestId(testIds.layout.pageTitle).scrollIntoViewIfNeeded();
}

async function openEmptyAnalyzer(page: Page): Promise<void> {
  if (/\/analyzer\/\d+$/.test(new URL(page.url()).pathname)) {
    await page.getByTestId(analyzer.newButton).click();
  } else {
    await page.getByTestId(testIds.nav.analyzer).click();
  }
  await page.waitForURL(/\/analyzer$/);
}

async function uploadSampleFile(page: Page, fileName: string): Promise<void> {
  const content = await readFile(path.join(repositoryRoot, 'Samples', fileName));
  await openEmptyAnalyzer(page);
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

test('figures of the requirements specification', async ({ page }) => {
  await mkdir(outputDirectory, { recursive: true });

  // ---- authentication
  await page.goto('/login');
  await expect(page.getByTestId(testIds.pages.login)).toBeVisible();
  await shot(page, '01-login');

  await page.getByTestId(testIds.login.registerLink).click();
  await expect(page.getByTestId(testIds.pages.register)).toBeVisible();
  await shot(page, '02-register');

  await register(page, newAccount('student'));
  await expect(page.getByTestId(testIds.dashboard.empty)).toBeVisible();
  await shot(page, '03-dashboard-empty');

  // ---- source code submission
  await page.getByTestId(testIds.nav.analyzer).click();
  await page.waitForURL(/\/analyzer$/);
  await expect(page.getByTestId(analyzer.editor)).toBeVisible();
  await shot(page, '04-analyzer-empty');

  await page.getByTestId(analyzer.sampleSelect).selectOption({ label: 'CombinedSmellsExample' });
  await expect(page.getByTestId(analyzer.editor)).toContainText('class');
  await shot(page, '05-analyzer-source-input');

  await uploadSampleFile(page, 'AdvancedRefactoringExample.cs');
  await expect(page.getByTestId(analyzer.editor)).toContainText('OrderProcessor');
  await shot(page, '06-analyzer-file-upload');

  // ---- analysis results
  await runAnalysis(page);
  await expect(page.getByTestId(analyzer.smellCount)).toHaveText('16');
  await shot(page, '07-analysis-results');

  await page.getByTestId(analyzer.findingsPanel).scrollIntoViewIfNeeded();
  await shot(page, '08-findings-and-editor-markers');

  const firstDetails = page.locator('[data-testid^="analyzer-smell-details-"]').first();
  await firstDetails.click();
  await elementShot(page, page.getByTestId(/^analyzer-smell-\d+$/).first(), '09-suggestion-details');

  const firstReason = page.locator('[data-testid^="analyzer-smell-reason-"]').first();
  await firstReason.scrollIntoViewIfNeeded();
  await elementShot(page, firstReason.locator('xpath=ancestor::*[starts-with(@data-testid,"analyzer-smell-")][1]'), '10-unsafe-fix-reason');
  await top(page);

  // ---- preview, apply, idempotence, undo
  await page.getByTestId(analyzer.previewButton).click();
  await expect(page.getByTestId(testIds.preview.diff)).toBeVisible();
  await expect(page.getByTestId(testIds.preview.validation)).toBeVisible();
  await shot(page, '11-refactoring-preview');
  await page.getByTestId(testIds.preview.validation).scrollIntoViewIfNeeded();
  await shot(page, '12-preview-validation');
  await top(page);

  await page.getByTestId(testIds.preview.applyButton).click();
  await page.waitForURL(/\/analyzer\/\d+$/);
  await expect(page.getByTestId(analyzer.result)).toBeVisible();
  await expect(page.getByTestId(analyzer.appliedCount)).toHaveText('13');
  await shot(page, '13-refactoring-applied');

  await page.getByTestId(analyzer.refactoredEditor).scrollIntoViewIfNeeded();
  await shot(page, '14-original-and-refactored');
  await page.getByTestId(analyzer.viewDiff).click();
  await expect(page.getByTestId(analyzer.diff)).toBeVisible();
  await page.getByTestId(analyzer.diff).scrollIntoViewIfNeeded();
  await shot(page, '15-diff-view');
  await page.getByTestId(analyzer.viewSplit).click();
  await top(page);

  await dismissToasts(page);
  await page.getByTestId(analyzer.applyAllButton).click();
  await expect(page.getByTestId(testIds.ui.toast('info'))).toBeVisible();
  await shot(page, '16-second-apply-no-changes', true);

  await dismissToasts(page);
  await page.getByTestId(analyzer.undoButton).click();
  await expect(page.getByTestId(analyzer.appliedCount)).toHaveText('0');
  await shot(page, '17-undo', true);

  await page.getByTestId(analyzer.applyAllButton).click();
  await expect(page.getByTestId(analyzer.appliedCount)).toHaveText('13');

  // ---- refused fixes and invalid source
  await uploadSampleFile(page, 'UnsafeRefactoringExample.cs');
  await runAnalysis(page);
  await page.getByTestId(analyzer.findingsPanel).scrollIntoViewIfNeeded();
  await shot(page, '18-unsafe-refactoring-refused');

  await uploadSampleFile(page, 'InvalidSyntaxExample.cs');
  await runAnalysis(page);
  await expect(page.getByTestId(analyzer.diagnostics)).toBeVisible();
  await shot(page, '19-invalid-source');

  // ---- history, catalog, dashboard
  await page.getByTestId(testIds.nav.history).click();
  await expect(page.getByTestId(testIds.history.table)).toBeVisible();
  await shot(page, '20-history');

  await page.getByTestId(testIds.history.searchInput).fill('Advanced');
  await expect(page.getByTestId(testIds.history.table).locator('tbody tr')).toHaveCount(1);
  await page.getByTestId(testIds.history.table).locator('tbody tr a').first().click();
  await expect(page.getByTestId(analyzer.summary)).toBeVisible();
  await expect(page.getByTestId(analyzer.appliedCount)).toHaveText('13');
  await shot(page, '21-saved-analysis');

  await page.getByTestId(testIds.nav.rules).click();
  await expect(page.getByTestId(testIds.rules.card('RF001'))).toBeVisible();
  await shot(page, '22-rule-catalog');
  await elementShot(page, page.getByTestId(testIds.rules.card('RF009')), '23-rule-automatic-fix');
  await elementShot(page, page.getByTestId(testIds.rules.card('RF004')), '24-rule-detection-only');

  await page.getByTestId(testIds.nav.dashboard).click();
  await expect(page.getByTestId(testIds.dashboard.stats)).toBeVisible();
  await shot(page, '25-dashboard');

  // ---- Turkish interface
  await switchLanguage(page, 'tr');
  await shot(page, '26-dashboard-tr');
  await page.getByTestId(testIds.nav.rules).click();
  await expect(page.getByTestId(testIds.rules.card('RF001'))).toBeVisible();
  await shot(page, '27-rule-catalog-tr');
  await switchLanguage(page, 'en');

  // ---- authorization: an ordinary user opens the administrator page
  await page.goto('/admin/logs');
  await expect(page.getByTestId(testIds.ui.forbidden)).toBeVisible();
  await shot(page, '28-access-denied');
  await logout(page);

  // ---- administrator
  await login(page, 'admin', adminPassword());
  await expect(page.getByTestId(testIds.layout.shell)).toBeVisible();
  await page.getByTestId(testIds.nav.adminLogs).click();
  await expect(page.getByTestId(testIds.adminLogs.table)).toBeVisible();
  await shot(page, '29-admin-audit-log');

  await page.goto('/swagger/index.html');
  await expect(page.locator('.opblock-tag-section').first()).toBeVisible();
  await shot(page, '30-swagger');
});
