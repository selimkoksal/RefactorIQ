import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { testIds } from '../src/app/testIds.ts';
import { analyzeSample, register, SAMPLE_FILE_NAME, SAMPLE_SOURCE, storedAnalysis, uploadSample } from './support/app.ts';

const analyzer = testIds.analyzer;
const preview = testIds.preview;

test.describe('Analysis and refactoring', () => {
  test.beforeEach(async ({ page }) => {
    await register(page);
  });

  test('4. a C# file is uploaded into the editor; another file type is refused', async ({ page }) => {
    await uploadSample(page);
    await expect(page.getByTestId(analyzer.editor)).toContainText('IsReady');

    await page.getByTestId(analyzer.fileUpload).setInputFiles({
      name: 'notes.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('not C#', 'utf8'),
    });
    await expect(page.getByTestId(testIds.ui.toast('error'))).toBeVisible();
    await expect(page.getByTestId(analyzer.fileNameInput)).toHaveValue(SAMPLE_FILE_NAME); // the draft is untouched
  });

  test('4b. a file that is not UTF-8 text is refused instead of being silently altered', async ({ page }) => {
    await uploadSample(page);

    // "// ş ğ" saved in the Windows-1254 code page: these two bytes are not valid UTF-8.
    await page.getByTestId(analyzer.fileUpload).setInputFiles({
      name: 'Legacy.cs',
      mimeType: 'text/plain',
      buffer: Buffer.concat([Buffer.from('// ', 'ascii'), Buffer.from([0xfe, 0x20, 0xf0]), Buffer.from('\nclass Legacy { }\n', 'ascii')]),
    });

    await expect(page.getByTestId(testIds.ui.toast('error'))).toBeVisible();
    await expect(page.getByTestId(analyzer.fileNameInput)).toHaveValue(SAMPLE_FILE_NAME);
    await expect(page.getByTestId(analyzer.editor)).toContainText('IsReady');
  });

  test('5-6. the code is really analysed and the problems are listed', async ({ page }) => {
    const id = await analyzeSample(page);
    const stored = await storedAnalysis(page, id);

    // What the server stored: exactly the uploaded text and the three smells built into the sample.
    expect(stored.originalCode).toBe(SAMPLE_SOURCE);
    expect(stored.smells.map((smell) => smell.ruleId).sort()).toEqual(['RF001', 'RF002', 'RF003']);
    expect(stored.smells.every((smell) => smell.isAutoFixable)).toBe(true);

    // What the user sees is the same.
    await expect(page.getByTestId(analyzer.smellCount)).toHaveText('3');
    await expect(page.getByTestId(analyzer.autoFixableCount)).toHaveText('3');
    for (const smell of stored.smells) {
      await expect(page.getByTestId(analyzer.smellItem(smell.id))).toContainText(smell.ruleId);
    }
    await expect(page.getByTestId(analyzer.undoButton)).toBeDisabled();
    await expect(page.getByTestId(analyzer.downloadRefactored)).toBeDisabled();
  });

  test('5b. source with a syntax error is reported as invalid and offers no fixes', async ({ page }) => {
    const id = await analyzeSample(page, 'Broken.cs', 'public class Broken { public void M( { }');
    const stored = await storedAnalysis(page, id);

    expect(stored.smells).toHaveLength(0);
    await expect(page.getByTestId(analyzer.diagnostics)).toBeVisible();
    await expect(page.getByTestId(analyzer.applyAllButton)).toBeDisabled();
  });

  test('7. a refactoring preview shows the diff and real validation results without storing anything', async ({ page }) => {
    const id = await analyzeSample(page);

    await page.getByTestId(analyzer.previewButton).click();
    await expect(page.getByTestId(testIds.pages.preview)).toBeVisible();
    await expect(page.getByTestId(preview.diff)).toBeVisible();
    await expect(page.getByTestId(preview.appliedCount)).toHaveText('3');
    await expect(page.getByTestId(preview.rejectedCount)).toHaveText('0');
    await expect(page.getByTestId(preview.fixItem(0))).toBeVisible();
    for (const stage of [preview.validationSyntax, preview.validationCompilation, preview.validationSemantic]) {
      await expect(page.getByTestId(stage)).toContainText('Passed');
    }

    const stored = await storedAnalysis(page, id);
    expect(stored.refactoredCode).toBeNull();
    expect(stored.appliedCount).toBe(0);
  });

  test('8. the automatic fixes are applied from the preview; applying again changes nothing', async ({ page }) => {
    const id = await analyzeSample(page);
    await page.getByTestId(analyzer.previewButton).click();
    await page.getByTestId(preview.applyButton).click();

    await page.waitForURL(new RegExp(`/analyzer/${id}$`));
    await expect(page.getByTestId(analyzer.appliedCount)).toHaveText('3');
    await expect(page.getByTestId(analyzer.resultApplied)).toContainText('3');

    const applied = await storedAnalysis(page, id);
    expect(applied.originalCode).toBe(SAMPLE_SOURCE); // the original is never modified
    expect(applied.refactoredCode).toContain('return flag;');
    expect(applied.refactoredCode).toContain('return value;');
    expect(applied.refactoredCode).not.toContain('== true');
    expect(applied.refactoredCode).not.toContain('!!');

    // Idempotence, seen by the user: a second "apply all" reports that nothing changed.
    await page.getByTestId(analyzer.applyAllButton).click();
    await expect(page.getByTestId(testIds.ui.toast('info'))).toBeVisible();
    const again = await storedAnalysis(page, id);
    expect(again.refactoredCode).toBe(applied.refactoredCode);
  });

  test('8c. going back to a refactored analysis does not overwrite a new draft', async ({ page }) => {
    await analyzeSample(page);
    await page.getByTestId(analyzer.applyAllButton).click();
    await expect(page.getByTestId(analyzer.appliedCount)).toHaveText('3');

    await page.getByTestId(analyzer.newButton).click();
    await page.waitForURL(/\/analyzer$/);
    await page.getByTestId(analyzer.fileUpload).setInputFiles({
      name: 'Draft.cs',
      mimeType: 'text/plain',
      buffer: Buffer.from('public class DraftMarker { }\n', 'utf8'),
    });
    await expect(page.getByTestId(analyzer.editor)).toContainText('DraftMarker');

    await page.goBack();
    await expect(page.getByTestId(analyzer.summary)).toBeVisible();
    await page.goForward();

    await expect(page.getByTestId(analyzer.fileNameInput)).toHaveValue('Draft.cs');
    await expect(page.getByTestId(analyzer.editor)).toContainText('DraftMarker');
    await expect(page.getByTestId(analyzer.editor)).not.toContainText('IsReady');
  });

  test('8d. the advanced sample: the five newer rules are fixed and the unsafe cases stay, each with a reason', async ({ page }) => {
    const source = await readFile(new URL('../../Samples/AdvancedRefactoringExample.cs', import.meta.url), 'utf8');
    const id = await analyzeSample(page, 'AdvancedRefactoringExample.cs', source);
    const stored = await storedAnalysis(page, id);

    expect([...new Set(stored.smells.map((smell) => smell.ruleId))].sort()).toEqual(['RF001', 'RF008', 'RF009', 'RF010', 'RF011', 'RF012']);
    await expect(page.getByTestId(analyzer.smellCount)).toHaveText('16');
    await expect(page.getByTestId(analyzer.autoFixableCount)).toHaveText('13');

    await page.getByTestId(analyzer.applyAllButton).click();
    await expect(page.getByTestId(analyzer.appliedCount)).toHaveText('13');

    const applied = await storedAnalysis(page, id);
    expect(applied.refactoredCode).not.toContain('using System.Text;');
    expect(applied.refactoredCode).not.toContain('int retries');
    expect(applied.refactoredCode).toContain('return count * price;');
    expect(applied.refactoredCode).toContain('var over = count > limit;');
    // Not provably safe, so still there: a call in an initializer, an else-if chain, a cast that copies a struct.
    expect(applied.refactoredCode).toContain('var started = DateTime.Now;');
    expect(applied.refactoredCode).toContain('else if (left > right)');
    expect(applied.refactoredCode).toContain('((Counter)counter).Next()');

    await page.getByTestId(analyzer.applyAllButton).click();
    await expect(page.getByTestId(testIds.ui.toast('info'))).toBeVisible();
    expect((await storedAnalysis(page, id)).refactoredCode).toBe(applied.refactoredCode);
  });

  test('8b. a single fix is applied on its own', async ({ page }) => {
    const id = await analyzeSample(page);
    const doubleNegation = (await storedAnalysis(page, id)).smells.find((smell) => smell.ruleId === 'RF003');
    if (doubleNegation === undefined) {
      throw new Error('The sample must contain an RF003 smell.');
    }

    await page.getByTestId(analyzer.smellApply(doubleNegation.id)).click();
    await expect(page.getByTestId(analyzer.appliedCount)).toHaveText('1');

    const stored = await storedAnalysis(page, id);
    expect(stored.refactoredCode).toContain('return value;');
    expect(stored.refactoredCode).toContain('flag == true'); // the other smells are untouched
  });

  test('9. applied changes are undone', async ({ page }) => {
    const id = await analyzeSample(page);
    await page.getByTestId(analyzer.applyAllButton).click();
    await expect(page.getByTestId(analyzer.appliedCount)).toHaveText('3');

    await page.getByTestId(analyzer.undoButton).click();
    await expect(page.getByTestId(analyzer.appliedCount)).toHaveText('0');
    await expect(page.getByTestId(analyzer.undoButton)).toBeDisabled();

    const stored = await storedAnalysis(page, id);
    expect(stored.appliedCount).toBe(0);
    expect(stored.canUndo).toBe(false);
    expect(stored.refactoredCode ?? stored.originalCode).toBe(SAMPLE_SOURCE);
  });

  test('10. the refactored code is downloaded as a file', async ({ page }) => {
    const id = await analyzeSample(page);
    await page.getByTestId(analyzer.applyAllButton).click();
    await expect(page.getByTestId(analyzer.appliedCount)).toHaveText('3');

    const downloadStarted = page.waitForEvent('download');
    await page.getByTestId(analyzer.downloadRefactored).click();
    const download = await downloadStarted;

    expect(download.suggestedFilename()).toMatch(/\.cs$/);
    const content = await readFile(await download.path(), 'utf8');
    const stored = await storedAnalysis(page, id);
    const byteOrderMark = String.fromCharCode(0xfeff);
    expect(content.startsWith(byteOrderMark) ? content.slice(1) : content).toBe(stored.refactoredCode);
    expect(content).toContain('return flag;');
    expect(content).toContain('\r\n'); // line endings of the upload are preserved
  });

  test('11. an earlier analysis is found in the history and opened again', async ({ page }) => {
    const id = await analyzeSample(page, 'HistoryCase.cs');
    await page.getByTestId(analyzer.applyAllButton).click();
    await expect(page.getByTestId(analyzer.appliedCount)).toHaveText('3');

    await page.getByTestId(testIds.nav.history).click();
    await expect(page.getByTestId(testIds.pages.history)).toBeVisible();
    await expect(page.getByTestId(testIds.history.row(id))).toContainText('HistoryCase.cs');

    await page.getByTestId(testIds.history.searchInput).fill('no-such-file');
    await expect(page.getByTestId(testIds.history.row(id))).toHaveCount(0);
    await page.getByTestId(testIds.history.searchInput).fill('historycase');
    await expect(page.getByTestId(testIds.history.row(id))).toBeVisible();

    await page.getByTestId(testIds.history.fileLink(id)).click();
    await page.waitForURL(new RegExp(`/analyzer/${id}$`));
    await expect(page.getByTestId(analyzer.smellCount)).toHaveText('3');
    await expect(page.getByTestId(analyzer.appliedCount)).toHaveText('3'); // the applied state was stored

    // The dashboard counts the same analysis.
    await page.getByTestId(testIds.nav.dashboard).click();
    await expect(page.getByTestId(testIds.dashboard.totalAnalyses)).toHaveText('1');
    await expect(page.getByTestId(testIds.dashboard.totalSmells)).toHaveText('3');
  });
});
