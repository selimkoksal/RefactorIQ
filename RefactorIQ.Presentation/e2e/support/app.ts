import { randomUUID } from 'node:crypto';
import { expect, type APIResponse, type Page } from '@playwright/test';
import { testIds } from '../../src/app/testIds.ts';

/*
 * Shared steps of the end-to-end tests. Every test creates its own user, so tests never depend
 * on each other or on existing data.
 */

export interface Account {
  userName: string;
  email: string;
  password: string;
}

/** A source file whose smells are known by construction: one RF001, one RF002, one RF003 - all safe to fix. */
export const SAMPLE_FILE_NAME = 'Sample.cs';
export const SAMPLE_SOURCE = [
  'public class Sample',
  '{',
  '    public bool IsReady(bool flag)',
  '    {',
  '        if (flag == true)',
  '        {',
  '            return true;',
  '        }',
  '        else',
  '        {',
  '            return false;',
  '        }',
  '    }',
  '',
  '    public bool Twice(bool value)',
  '    {',
  '        return !!value;',
  '    }',
  '}',
  '',
].join('\r\n');

export function newAccount(prefix = 'e2e'): Account {
  const unique = randomUUID().replaceAll('-', '').slice(0, 10);
  return {
    userName: `${prefix}_${unique}`,
    email: `${prefix}_${unique}@example.test`,
    password: `Pw!${unique}aA9`,
  };
}

/** Registers through the real form; the application signs the new user in and shows the dashboard. */
export async function register(page: Page, account: Account = newAccount()): Promise<Account> {
  await page.goto('/register');
  await page.getByTestId(testIds.register.userName).fill(account.userName);
  await page.getByTestId(testIds.register.email).fill(account.email);
  await page.getByTestId(testIds.register.password).fill(account.password);
  await page.getByTestId(testIds.register.confirmPassword).fill(account.password);
  await page.getByTestId(testIds.register.submit).click();
  await expect(page.getByTestId(testIds.pages.dashboard)).toBeVisible();
  return account;
}

export async function login(page: Page, userName: string, password: string): Promise<void> {
  await page.goto('/login');
  await page.getByTestId(testIds.login.userNameOrEmail).fill(userName);
  await page.getByTestId(testIds.login.password).fill(password);
  await page.getByTestId(testIds.login.submit).click();
}

export async function logout(page: Page): Promise<void> {
  await page.getByTestId(testIds.userMenu.button).click();
  await page.getByTestId(testIds.userMenu.logout).click();
  await expect(page.getByTestId(testIds.pages.login)).toBeVisible();
}

/** Uploads the sample file on the analyzer page (the same hidden file input the Upload button opens). */
export async function uploadSample(page: Page, fileName = SAMPLE_FILE_NAME, source = SAMPLE_SOURCE): Promise<void> {
  await page.getByTestId(testIds.nav.analyzer).click();
  await expect(page.getByTestId(testIds.pages.analyzer)).toBeVisible();
  await page.getByTestId(testIds.analyzer.fileUpload).setInputFiles({
    name: fileName,
    mimeType: 'text/plain',
    buffer: Buffer.from(source, 'utf8'),
  });
  await expect(page.getByTestId(testIds.analyzer.fileNameInput)).toHaveValue(fileName);
}

/** Uploads and analyses the sample; returns the id of the stored analysis (taken from the address bar). */
export async function analyzeSample(page: Page, fileName = SAMPLE_FILE_NAME, source = SAMPLE_SOURCE): Promise<number> {
  await uploadSample(page, fileName, source);
  await page.getByTestId(testIds.analyzer.analyzeButton).click();
  await page.waitForURL(/\/analyzer\/\d+$/);
  await expect(page.getByTestId(testIds.analyzer.summary)).toBeVisible();
  return Number(new URL(page.url()).pathname.split('/').pop());
}

/** The token of the signed-in browser session, for asking the API what is really stored. */
async function sessionToken(page: Page): Promise<string> {
  const raw = await page.evaluate<string | null>("window.localStorage.getItem('refactoriq.session')");
  return raw === null ? '' : (JSON.parse(raw) as { token: string }).token;
}

/** Calls the API as the signed-in user (or anonymously when nobody is signed in). */
export async function apiGet(page: Page, path: string): Promise<APIResponse> {
  const token = await sessionToken(page);
  return page.request.get(path, { headers: token === '' ? {} : { Authorization: `Bearer ${token}` } });
}

export interface StoredAnalysis {
  id: number;
  fileName: string;
  originalCode: string;
  refactoredCode: string | null;
  appliedCount: number;
  canUndo: boolean;
  smells: Array<{ id: number; ruleId: string; isAutoFixable: boolean; status: string }>;
}

export async function storedAnalysis(page: Page, id: number): Promise<StoredAnalysis> {
  const response = await apiGet(page, `/api/analyses/${id}`);
  expect(response.status()).toBe(200);
  return (await response.json()) as StoredAnalysis;
}

export function adminPassword(): string {
  const password = process.env.E2E_ADMIN_PASSWORD;
  if (password === undefined || password === '') {
    throw new Error('E2E_ADMIN_PASSWORD is not set. Run the end-to-end tests through Scripts/Test.ps1.');
  }
  return password;
}
