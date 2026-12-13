// Verifies that the English and Turkish locale folders are in sync:
// same files, same (nested) keys, same value kinds and the same {{placeholders}}.
// Exits with code 1 and prints every difference, so `npm run lint` fails on a missing translation.
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const localesDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'i18n', 'locales');
const BASE = 'en';
const OTHER = 'tr';

const problems = [];

function listJsonFiles(language) {
  return readdirSync(join(localesDir, language))
    .filter((name) => name.endsWith('.json'))
    .sort();
}

function readJson(language, file) {
  const path = join(localesDir, language, file);
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    problems.push(`${language}/${file}: invalid JSON (${error.message})`);
    return {};
  }
}

/** Flattens nested objects and arrays to a Map of "a.b.0.c" -> leaf value. */
function flatten(value, prefix, out) {
  if (value !== null && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      flatten(child, prefix ? `${prefix}.${key}` : key, out);
    }
    return out;
  }
  out.set(prefix, value);
  return out;
}

function placeholders(text) {
  return [...String(text).matchAll(/\{\{\s*([^}\s,]+)[^}]*\}\}/g)].map((match) => match[1]).sort().join(', ');
}

function checkValues(language, file, entries) {
  for (const [key, value] of entries) {
    if (typeof value !== 'string') {
      problems.push(`${language}/${file}: "${key}" must be a string (found ${value === null ? 'null' : typeof value})`);
    } else if (value.trim() === '') {
      problems.push(`${language}/${file}: "${key}" is empty`);
    }
  }
}

const baseFiles = listJsonFiles(BASE);
const otherFiles = listJsonFiles(OTHER);

for (const file of baseFiles.filter((name) => !otherFiles.includes(name))) {
  problems.push(`${OTHER}/${file}: file is missing (exists in ${BASE})`);
}
for (const file of otherFiles.filter((name) => !baseFiles.includes(name))) {
  problems.push(`${BASE}/${file}: file is missing (exists in ${OTHER})`);
}

let keyCount = 0;
for (const file of baseFiles.filter((name) => otherFiles.includes(name))) {
  const base = flatten(readJson(BASE, file), '', new Map());
  const other = flatten(readJson(OTHER, file), '', new Map());
  keyCount += base.size;

  checkValues(BASE, file, base);
  checkValues(OTHER, file, other);

  for (const key of base.keys()) {
    if (!other.has(key)) {
      problems.push(`${OTHER}/${file}: missing key "${key}"`);
    }
  }
  for (const key of other.keys()) {
    if (!base.has(key)) {
      problems.push(`${BASE}/${file}: missing key "${key}" (exists in ${OTHER})`);
    }
  }
  for (const [key, value] of base) {
    if (other.has(key) && placeholders(value) !== placeholders(other.get(key))) {
      problems.push(
        `${file}: "${key}" uses different placeholders (${BASE}: [${placeholders(value)}], ${OTHER}: [${placeholders(other.get(key))}])`,
      );
    }
  }
}

if (problems.length > 0) {
  console.error(`i18n check failed with ${problems.length} problem(s):`);
  for (const problem of problems) {
    console.error(`  - ${problem}`);
  }
  process.exit(1);
}

console.log(`i18n check passed: ${baseFiles.length} files, ${keyCount} keys, ${BASE} and ${OTHER} are in sync.`);
