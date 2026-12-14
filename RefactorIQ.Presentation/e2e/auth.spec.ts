import { expect, test } from '@playwright/test';
import { testIds } from '../src/app/testIds.ts';
import { login, logout, newAccount, register } from './support/app.ts';

test.describe('Account and main screen', () => {
  test('1. a visitor registers and is signed in as an ordinary user', async ({ page }) => {
    const account = await register(page);

    await page.getByTestId(testIds.userMenu.button).click();
    await expect(page.getByTestId(testIds.userMenu.userName)).toHaveText(account.userName);
    await expect(page.getByTestId(testIds.userMenu.email)).toHaveText(account.email);
    await expect(page.getByTestId(testIds.userMenu.role)).toHaveText('User');
  });

  test('1b. registration reports a user name that is already taken', async ({ page }) => {
    const account = await register(page);
    await logout(page);

    await page.goto('/register');
    await page.getByTestId(testIds.register.userName).fill(account.userName);
    await page.getByTestId(testIds.register.email).fill(`other_${account.email}`);
    await page.getByTestId(testIds.register.password).fill(account.password);
    await page.getByTestId(testIds.register.confirmPassword).fill(account.password);
    await page.getByTestId(testIds.register.submit).click();

    await expect(page.getByTestId(testIds.register.form)).toContainText(/already/i);
    await expect(page.getByTestId(testIds.pages.register)).toBeVisible();
  });

  test('2. a registered user signs in; a wrong password is refused', async ({ page }) => {
    const account = await register(page);
    await logout(page);

    await login(page, account.userName, `${account.password}x`);
    await expect(page.getByTestId(testIds.login.error)).toBeVisible();
    await expect(page.getByTestId(testIds.pages.login)).toBeVisible();

    await login(page, account.userName, account.password);
    await expect(page.getByTestId(testIds.pages.dashboard)).toBeVisible();

    // The session survives a reload of the page.
    await page.reload();
    await expect(page.getByTestId(testIds.pages.dashboard)).toBeVisible();
  });

  test('3. the main screen opens with navigation and an empty dashboard for a new user', async ({ page }) => {
    await register(page);

    await expect(page.getByTestId(testIds.layout.sidebar)).toBeVisible();
    for (const link of [testIds.nav.dashboard, testIds.nav.analyzer, testIds.nav.history, testIds.nav.rules]) {
      await expect(page.getByTestId(link)).toBeVisible();
    }
    await expect(page.getByTestId(testIds.nav.adminLogs)).toHaveCount(0); // not an administrator
    await expect(page.getByTestId(testIds.dashboard.empty)).toBeVisible();

    await page.getByTestId(testIds.nav.rules).click();
    await expect(page.getByTestId(testIds.pages.rules)).toBeVisible();
    const ruleIds = Array.from({ length: 12 }, (_, index) => `RF${String(index + 1).padStart(3, '0')}`);
    for (const ruleId of ruleIds) {
      await expect(page.getByTestId(testIds.rules.card(ruleId))).toBeVisible();
    }
    await expect(page.getByTestId(testIds.rules.list).locator('article')).toHaveCount(12);
  });

  test('3b. the interface language switches to Turkish and the choice is remembered', async ({ page }) => {
    await register(page, newAccount('lang'));
    await expect(page.getByTestId(testIds.layout.pageTitle)).toHaveText('Dashboard');

    await page.getByTestId(testIds.languageSwitcher.option('tr')).click();
    await expect(page.getByTestId(testIds.layout.pageTitle)).not.toHaveText('Dashboard');
    await expect(page.locator('html')).toHaveAttribute('lang', 'tr');
    const turkishTitle = await page.getByTestId(testIds.layout.pageTitle).innerText();

    await page.reload();
    await expect(page.getByTestId(testIds.layout.pageTitle)).toHaveText(turkishTitle);
    await expect(page.locator('html')).toHaveAttribute('lang', 'tr');
  });
});
