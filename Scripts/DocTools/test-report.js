// Writes Documentation/13_TEST_REPORT.md from a real evidence folder produced by Scripts/Test.ps1.
// Usage: node test-report.js <evidence folder name>
// Every number comes from Evidence/<name>/ (summary.txt, the three .trx files, e2e-report.json).
// The Turkish prose is in test-report.template.md, the per-class descriptions in test-report.texts.json.
// A run that did not pass completely is refused: the report is never written as green by hand.
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..', '..');
const evidence = process.argv[2];
if (!evidence) {
  console.error('Usage: node test-report.js <evidence folder name>');
  process.exit(2);
}
const folder = path.join(root, 'Evidence', evidence);
const read = (name) => fs.readFileSync(path.join(folder, name), 'utf8').replace(/^﻿/, '');
const texts = JSON.parse(fs.readFileSync(path.join(__dirname, 'test-report.texts.json'), 'utf8'));

const summary = read('summary.txt');
if (!summary.trim().endsWith('Overall: PASSED')) {
  throw new Error('The evidence run did not pass completely; the report must not be written as green.');
}
const summaryLines = summary.split(/\r?\n/);

function step(label) {
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = summary.match(new RegExp(`^(PASS|FAIL|NOT RUN)\\s+${escaped}\\s+(.*)$`, 'm'));
  if (!match) throw new Error(`No summary line for ${label}`);
  return { state: match[1], detail: match[2].trim() };
}

// ---- .NET test categories: outcome counts per test class, read from the .trx file -------------
function attribute(tag, name) {
  const match = tag.match(new RegExp(`\\b${name}="([^"]*)"`));
  return match ? match[1] : null;
}

function category(name) {
  const trx = read(`${name}.trx`);
  const classOfTest = new Map();
  for (const test of trx.matchAll(/<UnitTest\s[^>]*>[\s\S]*?<\/UnitTest>/g)) {
    const id = attribute(test[0].match(/<UnitTest\s[^>]*>/)[0], 'id');
    const className = attribute(test[0].match(/<TestMethod\s[^>]*>/)[0], 'className');
    classOfTest.set(id, className.split('.').pop());
  }
  const counts = new Map();
  for (const result of trx.matchAll(/<UnitTestResult\s[^>]*>/g)) {
    const className = classOfTest.get(attribute(result[0], 'testId'));
    if (!className) throw new Error(`${name}.trx: a result refers to an unknown test`);
    const row = counts.get(className) ?? { passed: 0, failed: 0, skipped: 0 };
    const outcome = attribute(result[0], 'outcome');
    if (outcome === 'Passed') row.passed += 1;
    else if (outcome === 'Failed') row.failed += 1;
    else row.skipped += 1;
    counts.set(className, row);
  }

  const lines = ['| Test sınıfı | Geçen | Başarısız | Atlanan | Neyi sınar? |', '|---|---:|---:|---:|---|'];
  const total = { passed: 0, failed: 0, skipped: 0 };
  for (const className of [...counts.keys()].sort()) {
    const row = counts.get(className);
    const description = texts.DESCRIPTIONS[className];
    if (!description) throw new Error(`No description for ${className} in test-report.texts.json`);
    lines.push(`| \`${className}\` | ${row.passed} | ${row.failed} | ${row.skipped} | ${description} |`);
    total.passed += row.passed;
    total.failed += row.failed;
    total.skipped += row.skipped;
  }
  lines.push(`| **Toplam** | **${total.passed}** | **${total.failed}** | **${total.skipped}** | |`);
  return { ...total, table: lines.join('\n') };
}

// ---- Playwright: one row per scenario, read from the JSON report ------------------------------
function endToEnd() {
  const report = JSON.parse(read('e2e-report.json'));
  const lines = ['| Dosya | Senaryo | Sonuç |', '|---|---|---|'];
  const walk = (suite, file) => {
    for (const child of suite.suites ?? []) walk(child, file);
    for (const spec of suite.specs ?? []) {
      const status = spec.tests.at(-1).results.at(-1).status;
      const key = spec.title.split(' ')[0];
      const title = texts.E2E_TITLES[key];
      if (!title) throw new Error(`No Turkish title for "${spec.title}" in test-report.texts.json`);
      lines.push(`| \`${file}\` | ${key} ${title} | ${status === 'passed' ? 'Geçti' : status} |`);
    }
  };
  for (const suite of report.suites) walk(suite, suite.title);
  const stats = report.stats;
  return { passed: stats.expected, failed: stats.unexpected, flaky: stats.flaky, skipped: stats.skipped, table: lines.join('\n') };
}

const unit = category('Unit');
const integration = category('Integration');
const architecture = category('Architecture');
const e2e = endToEnd();

const values = {
  evidence,
  environment: summaryLines[1],
  runTime: summaryLines[0].replace('RefactorIQ - test run', 'Çalıştırma zamanı:'),
  secretScan: step('Secret scan').detail.replace('tracked files, no findings', 'izlenen dosya tarandı, bulgu yok'),
  total: unit.passed + integration.passed + architecture.passed + e2e.passed,
  totalFailed: unit.failed + integration.failed + architecture.failed + e2e.failed,
  unit,
  integration,
  architecture,
  e2e,
  step: {
    build: step('Build').state,
    unit: step('Unit tests').state,
    integration: step('Integration tests').state,
    architecture: step('Architecture tests').state,
    frontendLint: step('Frontend lint').state,
    frontendBuild: step('Frontend build').state,
    secretScan: step('Secret scan').state,
    e2e: step('End-to-end tests').state,
  },
};

const template = fs.readFileSync(path.join(__dirname, 'test-report.template.md'), 'utf8');
const text = template.replace(/\{\{([A-Za-z0-9.]+)\}\}/g, (_, key) => {
  const value = key.split('.').reduce((current, part) => (current == null ? undefined : current[part]), values);
  if (value === undefined) throw new Error(`The template uses an unknown value: ${key}`);
  return String(value);
});

const output = path.join(root, 'Documentation', '13_TEST_REPORT.md');
fs.writeFileSync(output, text, 'utf8');
console.log('written', output, `${values.total} tests, ${values.totalFailed} failed`);
