import { expect, test } from '@playwright/test';
import { testIds } from '../src/app/testIds.ts';
import { adminPassword, analyzeSample, apiGet, login, logout, newAccount, register } from './support/app.ts';

test.describe('Access control and audit log', () => {
  test('12a. a visitor who is not signed in reaches neither the pages nor the API', async ({ page }) => {
    for (const path of ['/', '/analyzer', '/history', '/admin/logs']) {
      await page.goto(path);
      await expect(page.getByTestId(testIds.pages.login)).toBeVisible();
    }

    for (const path of ['/api/analyses', '/api/dashboard', '/api/admin/logs', '/api/auth/me']) {
      expect((await apiGet(page, path)).status(), path).toBe(401);
    }
  });

  test('12b. a user cannot open the analysis of another user', async ({ page }) => {
    await register(page, newAccount('owner'));
    const id = await analyzeSample(page);
    await logout(page);

    await register(page, newAccount('other'));
    await page.goto(`/analyzer/${id}`);

    await expect(page.getByTestId(testIds.ui.errorState)).toBeVisible();
    await expect(page.getByTestId(testIds.analyzer.summary)).toHaveCount(0);
    expect((await apiGet(page, `/api/analyses/${id}`)).status()).toBe(404); // "not found": existence is not revealed
    expect((await apiGet(page, `/api/analyses/${id}/download?version=original`)).status()).toBe(404);
  });

  test('12c. an ordinary user cannot use the administrator screen', async ({ page }) => {
    await register(page);

    await page.goto('/admin/logs');
    await expect(page.getByTestId(testIds.ui.forbidden)).toBeVisible();
    await expect(page.getByTestId(testIds.adminLogs.table)).toHaveCount(0);
    expect((await apiGet(page, '/api/admin/logs')).status()).toBe(403); // the server decides, not the route guard
  });

  test('12d. signing out forgets the page: the next user starts on their own dashboard', async ({ page }) => {
    const next = await register(page, newAccount('next'));
    await logout(page);
    await register(page, newAccount('owner'));
    await analyzeSample(page);
    await logout(page); // signed out while looking at /analyzer/<id>

    // No page.goto here: the login page is used exactly as the sign-out left it.
    await page.getByTestId(testIds.login.userNameOrEmail).fill(next.userName);
    await page.getByTestId(testIds.login.password).fill(next.password);
    await page.getByTestId(testIds.login.submit).click();

    await expect(page.getByTestId(testIds.pages.dashboard)).toBeVisible();
    await expect(page.getByTestId(testIds.ui.errorState)).toHaveCount(0);
    expect(new URL(page.url()).pathname).toBe('/');

    // A deep link opened while signed out is still honoured after signing in.
    await logout(page);
    await page.goto('/history');
    await expect(page.getByTestId(testIds.pages.login)).toBeVisible();
    await page.getByTestId(testIds.login.userNameOrEmail).fill(next.userName);
    await page.getByTestId(testIds.login.password).fill(next.password);
    await page.getByTestId(testIds.login.submit).click();
    await expect(page.getByTestId(testIds.pages.history)).toBeVisible();
  });

  test('13. the administrator sees the audit log, including a refused access attempt', async ({ page }) => {
    // Something worth auditing: one user tries to read the analysis of another.
    await register(page, newAccount('victim'));
    const id = await analyzeSample(page);
    await logout(page);
    const intruder = await register(page, newAccount('intruder'));
    expect((await apiGet(page, `/api/analyses/${id}`)).status()).toBe(404);
    await logout(page);

    await login(page, 'admin', adminPassword());
    await expect(page.getByTestId(testIds.pages.dashboard)).toBeVisible();
    await page.getByTestId(testIds.nav.adminLogs).click();
    await expect(page.getByTestId(testIds.pages.adminLogs)).toBeVisible();
    await expect(page.getByTestId(testIds.adminLogs.table)).toBeVisible();

    await page.getByTestId(testIds.adminLogs.userNameFilter).fill(intruder.userName);
    const rows = page.getByTestId(testIds.adminLogs.table).locator('tbody tr');
    const refused = rows.filter({ hasText: 'Unauthorized access' });
    await expect(refused).toHaveCount(1);
    await expect(refused).toContainText('Failure'); // recorded as an unsuccessful action
    await expect(rows.filter({ hasText: 'Register' })).toHaveCount(1);
    await expect(rows.filter({ hasNotText: intruder.userName })).toHaveCount(0); // the filter really filters

    // Nothing sensitive is shown.
    const tableText = await page.getByTestId(testIds.adminLogs.table).innerText();
    expect(tableText).not.toContain(intruder.password);
    expect(tableText).not.toMatch(/eyJ[A-Za-z0-9_-]{10,}\./); // no token
  });
});
