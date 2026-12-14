// Builds the Software Requirements Specification of RefactorIQ.
//
//   node build-srs.js [evidence folder name]
//
// Input : Documentation/SRS/Sources/{requirements,usecases,content}.js and database-schema.txt, the rule
//         descriptors in RefactorIQ.Languages.CSharp, the newest fully passed Evidence/<run> folder,
//         Documentation/SRS/Diagrams/*.png and Documentation/SRS/Screenshots/*.png.
// Output: Documentation/SRS/RefactorIQ_SRS.docx, RefactorIQ_SRS.md and Sources/consistency-report.txt.
//
// Before anything is written the script checks that every requirement, use case, source file, test, figure
// and section reference in the document points at something that exists. One broken reference fails the build.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');
const D = require('docx');

const repo = path.resolve(__dirname, '..', '..', '..');
const srsDir = path.join(repo, 'Documentation', 'SRS');
const sourcesDir = path.join(srsDir, 'Sources');
const read = (...parts) => fs.readFileSync(path.join(repo, ...parts), 'utf8');
const exists = (...parts) => fs.existsSync(path.join(repo, ...parts));

const requirements = require(path.join(sourcesDir, 'requirements.js'));
const useCaseModel = require(path.join(sourcesDir, 'usecases.js'));
const buildContent = require(path.join(sourcesDir, 'content.js'));

const problems = [];
const fail = (message) => problems.push(message);

// ------------------------------------------------------------------------------------------------ real sources

function loadRules() {
  const rules = [];
  for (const folder of ['Detectors', 'Refactoring']) {
    const dir = path.join(repo, 'RefactorIQ.Languages.CSharp', folder);
    for (const file of fs.readdirSync(dir).filter((name) => name.endsWith('.cs')).sort()) {
      const code = fs.readFileSync(path.join(dir, file), 'utf8');
      const start = code.indexOf('Id: "RF');
      if (start < 0) continue;
      const block = code.slice(start, code.indexOf('Parameters:', start));
      const text = (key) => {
        const match = new RegExp(`${key}:\\s*("(?:[^"\\\\]|\\\\.)*")`).exec(block);
        if (!match) throw new Error(`${file}: descriptor field ${key} not found`);
        return JSON.parse(match[1]);
      };
      const word = (key) => new RegExp(`${key}:\\s*(?:\\w+\\.)?(\\w+)`).exec(block)[1];
      const safetyBlock = block.slice(block.indexOf('SafetyConditions:'), block.indexOf('ExampleBefore:'));
      const className = file.slice(0, -3);
      const testClass = folder === 'Detectors' ? `${className}Tests` : `${className.replace(/Rule$/, '')}Tests`;
      rules.push({
        id: text('Id'), name: text('Name'), category: word('Category'), severity: word('Severity'),
        description: text('Description'), rationale: text('Rationale'), suggestion: text('Suggestion'),
        autoFix: word('SupportsAutoFix') === 'true', detection: text('DetectionCriteria'),
        safety: [...safetyBlock.matchAll(/"(?:[^"\\]|\\.)*"/g)].map((match) => JSON.parse(match[0])),
        before: text('ExampleBefore'), after: text('ExampleAfter'),
        className, file: `RefactorIQ.Languages.CSharp/${folder}/${file}`, testClass,
      });
    }
  }
  return rules.sort((a, b) => a.id.localeCompare(b.id));
}

function loadSchema() {
  const lines = fs.readFileSync(path.join(sourcesDir, 'database-schema.txt'), 'utf8').split(/\r?\n/);
  const sections = {};
  let current = null;
  for (const line of lines) {
    if (line.startsWith('== ')) { current = line.slice(3).split(' (')[0].trim(); sections[current] = []; continue; }
    if (!current || !line.startsWith('|')) continue;
    sections[current].push(line.slice(1, -1).split('|').map((cell) => cell.trim()));
  }
  const body = (name) => sections[name].slice(1); // without the header row
  const tables = {};
  for (const [table, , column, type, nullable, identity] of body('COLUMNS')) {
    (tables[table] ??= { columns: [], constraints: [], indexes: [] }).columns.push({ column, type, nullable: nullable === 'YES', identity: identity === 'YES' });
  }
  for (const [table, name, type, definition] of body('CONSTRAINTS')) {
    if (type !== 'n') tables[table].constraints.push({ name, type, definition });
  }
  for (const [table, name, definition] of body('INDEXES')) tables[table].indexes.push({ name, definition });
  const [database, port, version, role] = body('SERVER AND DATABASE')[0];
  return {
    database, port, version, role, tables,
    owners: Object.fromEntries(body('TABLES').map(([table, owner]) => [table, owner])),
    privileges: Object.fromEntries(body('TABLE PRIVILEGES OF THE RUNTIME ROLE')),
    migrations: body('APPLIED MIGRATIONS').map(([id, product]) => ({ id, product })),
  };
}

function loadEvidence(requested) {
  const root = path.join(repo, 'Evidence');
  const runs = requested ? [requested] : fs.readdirSync(root).filter((name) => /^\d{8}-\d{6}$/.test(name)).sort().reverse();
  for (const run of runs) {
    const file = path.join(root, run, 'summary.txt');
    if (!fs.existsSync(file)) continue;
    const summary = fs.readFileSync(file, 'utf8');
    if (!/Overall: PASSED\s*$/.test(summary) || /NOT RUN|FAIL/.test(summary)) continue;
    const steps = [...summary.matchAll(/^(PASS)\s+(.+?)\s{2,}(.+)$/gm)].map(([, status, name, detail]) => ({ status, name: name.trim(), detail: detail.trim() }));
    const counts = (name) => {
      const step = steps.find((candidate) => candidate.name === name);
      const numbers = /passed (\d+), failed (\d+)(?:, flaky (\d+))?, skipped (\d+), total (\d+)/.exec(step.detail);
      return { passed: +numbers[1], failed: +numbers[2], skipped: +numbers[4], total: +numbers[5] };
    };
    const header = summary.split(/\r?\n/);
    const perClass = {};
    for (const [suite, trx] of [['Unit', 'Unit.trx'], ['Integration', 'Integration.trx'], ['Architecture', 'Architecture.trx']]) {
      const xml = fs.readFileSync(path.join(root, run, trx), 'utf8');
      for (const [, className] of xml.matchAll(/<TestMethod[^>]*className="([^"]+)"/g)) {
        const short = className.split('.').pop();
        (perClass[suite] ??= {})[short] = (perClass[suite][short] ?? 0) + 1;
      }
      const failed = (xml.match(/outcome="Failed"/g) ?? []).length;
      if (failed) fail(`Evidence ${run}: ${trx} contains ${failed} failed results.`);
    }
    const unit = counts('Unit tests');
    const integration = counts('Integration tests');
    const architecture = counts('Architecture tests');
    const e2e = counts('End-to-end tests');
    return {
      run, date: header[0].replace('RefactorIQ - test run ', '').trim(), environment: header[1].trim(), steps, perClass,
      unit, integration, architecture, e2e, total: unit.total + integration.total + architecture.total + e2e.total,
    };
  }
  throw new Error('No fully passed evidence folder was found. Run Scripts\\Test.ps1 first.');
}

function loadEndToEndTitles() {
  const dir = path.join(repo, 'RefactorIQ.Presentation', 'e2e');
  const titles = [];
  for (const file of fs.readdirSync(dir).filter((name) => name.endsWith('.spec.ts'))) {
    for (const [, title] of fs.readFileSync(path.join(dir, file), 'utf8').matchAll(/^\s*test\('([^']+)'/gm)) titles.push({ file, title, id: title.split('. ')[0] });
  }
  return titles;
}

function testFiles() {
  const found = new Map();
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) { if (!['bin', 'obj'].includes(entry.name)) walk(path.join(dir, entry.name)); }
      else if (entry.name.endsWith('Tests.cs')) found.set(entry.name.slice(0, -3), path.join(dir, entry.name));
    }
  };
  walk(path.join(repo, 'RefactorIQ.Tests'));
  return found;
}

// ------------------------------------------------------------------------------------------------ consistency

function checkModel(evidence, e2eTitles) {
  const { functional, nonFunctional, functionalSections, nonFunctionalSections } = requirements;
  const { actors, useCases } = useCaseModel;
  const tests = testFiles();
  const useCaseIds = new Set(useCases.map((useCase) => useCase.id));
  const functionalIds = new Set(functional.map((requirement) => requirement.id));
  const statuses = ['Verified', 'Partially Verified', 'Manually Verified', 'Not Verified', 'Not Applicable'];

  const sequential = (items, prefix, digits) => items.forEach((item, index) => {
    const expected = `${prefix}-${String(index + 1).padStart(digits, '0')}`;
    if (item.id !== expected) fail(`Identifier ${item.id} should be ${expected} (identifiers must be unique and consecutive).`);
  });
  sequential(functional, 'FR', 3);
  sequential(nonFunctional, 'NFR', 3);
  sequential(useCases, 'UC', 2);

  const checkTests = (requirement) => {
    for (const reference of requirement.tests) {
      if (reference.startsWith('E2E ')) {
        if (!e2eTitles.some((title) => title.id === reference.slice(4))) fail(`${requirement.id}: end-to-end scenario "${reference}" does not exist.`);
      } else if (reference.startsWith('Evidence: ')) {
        const name = reference.slice(10);
        if (name !== 'summary' && !evidence.steps.some((step) => step.name === name)) fail(`${requirement.id}: evidence step "${name}" not found.`);
      } else {
        const [className, method] = reference.split('.');
        if (!tests.has(className)) fail(`${requirement.id}: test class ${className} does not exist.`);
        else if (method && !fs.readFileSync(tests.get(className), 'utf8').includes(` ${method}(`)) fail(`${requirement.id}: test ${reference} does not exist.`);
      }
    }
    for (const file of requirement.src) if (!exists(file)) fail(`${requirement.id}: source ${file} does not exist.`);
    if (!statuses.includes(requirement.status)) fail(`${requirement.id}: unknown status ${requirement.status}.`);
    if (requirement.status === 'Verified' && requirement.tests.length === 0) fail(`${requirement.id}: status Verified needs at least one test.`);
    if (requirement.method === 'Test' && requirement.tests.length === 0) fail(`${requirement.id}: method Test needs at least one test.`);
  };

  const sectionIds = new Set(functionalSections.map(([id]) => id));
  for (const requirement of functional) {
    if (!sectionIds.has(requirement.sec)) fail(`${requirement.id}: unknown section ${requirement.sec}.`);
    for (const id of requirement.uc) {
      if (!useCaseIds.has(id)) fail(`${requirement.id}: related use case ${id} does not exist.`);
      else if (!useCases.find((useCase) => useCase.id === id).frs.includes(requirement.id)) fail(`${requirement.id} names ${id}, but ${id} does not list ${requirement.id}.`);
    }
    checkTests(requirement);
  }
  const nfrSections = new Set(nonFunctionalSections.map(([id]) => id));
  for (const requirement of nonFunctional) {
    if (!nfrSections.has(requirement.sec)) fail(`${requirement.id}: unknown section ${requirement.sec}.`);
    checkTests(requirement);
  }
  for (const [id] of functionalSections) if (!functional.some((requirement) => requirement.sec === id)) fail(`Section ${id} has no functional requirement.`);
  for (const [id] of nonFunctionalSections) if (!nonFunctional.some((requirement) => requirement.sec === id)) fail(`Section ${id} has no non-functional requirement.`);

  const actorIds = new Set(actors.map((actor) => actor.id));
  for (const useCase of useCases) {
    if (useCase.frs.length === 0) fail(`${useCase.id} has no related functional requirement.`);
    for (const id of useCase.frs) {
      if (!functionalIds.has(id)) fail(`${useCase.id}: related requirement ${id} does not exist.`);
      else if (!functional.find((requirement) => requirement.id === id).uc.includes(useCase.id)) fail(`${useCase.id} lists ${id}, but ${id} does not name ${useCase.id}.`);
    }
    for (const id of [...(useCase.includes ?? []), ...(useCase.extends ? [useCase.extends] : [])]) if (!useCaseIds.has(id)) fail(`${useCase.id}: relationship to unknown use case ${id}.`);
    for (const name of [useCase.actor, ...useCase.actors]) if (!actorIds.has(name)) fail(`${useCase.id}: unknown actor ${name}.`);
  }
}

// ------------------------------------------------------------------------------------------------ block model

const blocks = [];
const push = (block) => { blocks.push(block); return block; };
const api = {
  h1: (text) => push({ t: 'h', level: 1, text }),
  h2: (text) => push({ t: 'h', level: 2, text }),
  h3: (text) => push({ t: 'h', level: 3, text }),
  p: (...texts) => texts.forEach((text) => push({ t: 'p', text })),
  note: (text) => push({ t: 'p', text, note: true }),
  ul: (items) => push({ t: 'ul', items }),
  ol: (items) => push({ t: 'ol', items }),
  code: (text) => push({ t: 'code', lines: text.split('\n') }),
  table: (id, caption, head, rows, options = {}) => push({ t: 'table', id, caption, head, rows, ...options }),
  card: (title, bookmark, rows) => push({ t: 'card', title, bookmark, rows }),
  info: (rows) => push({ t: 'card', rows }),
  figure: (id, caption, file, options = {}) => push({ t: 'figure', id, caption, file, ...options }),
  toc: (kind) => push({ t: 'toc', kind }),
  front: (text) => push({ t: 'front', text }),
  pageBreak: () => push({ t: 'break' }),
  landscape: (build) => { push({ t: 'orientation', value: 'landscape' }); build(); push({ t: 'orientation', value: 'portrait' }); },
};

const slug = (text) => text.replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '');
const numberOfHeading = (text) => (/^(\d+(?:\.\d+)*)\s/.exec(text) ?? [])[1];

function numberBlocks() {
  const numbers = { figure: new Map(), table: new Map() };
  const sections = new Set();
  let figures = 0;
  let tables = 0;
  for (const block of blocks) {
    if (block.t === 'figure') { block.n = ++figures; if (numbers.figure.has(block.id)) fail(`Duplicate figure id ${block.id}.`); numbers.figure.set(block.id, block.n); }
    if (block.t === 'table') { block.n = ++tables; if (numbers.table.has(block.id)) fail(`Duplicate table id ${block.id}.`); numbers.table.set(block.id, block.n); }
    if (block.t === 'h') { const number = numberOfHeading(block.text); if (number) { if (sections.has(number)) fail(`Duplicate section number ${number}.`); sections.add(number); } }
  }
  return { numbers, sections, figures, tables };
}

const TOKEN = /(\*\*[^*]+\*\*|(?<![\w*])\*[^*\s](?:[^*]*[^*\s])?\*(?![\w*])|`[^`]+`|\{\{(?:fig|tbl):[a-z0-9-]+\}\}|\[[^\]]+\]\(https?:[^)\s]+\)|\bN?FR-\d{3}\b|\bUC-\d{2}\b|\bSections? \d+(?:\.\d+)*)/g;

function tokens(text, index) {
  const parts = [];
  for (const piece of String(text).split(TOKEN)) {
    if (!piece) continue;
    if (piece.includes('{{') && !/^\{\{(fig|tbl):[a-z0-9-]+\}\}$/.test(piece)) fail(`Unresolved reference in text: ${piece.slice(piece.indexOf('{{'), piece.indexOf('{{') + 40)}`);
    let match;
    if (piece.startsWith('**') && piece.endsWith('**') && piece.length > 4) parts.push({ kind: 'bold', text: piece.slice(2, -2) });
    else if (piece.startsWith('*') && piece.endsWith('*') && piece.length > 2) parts.push({ kind: 'italic', text: piece.slice(1, -1) });
    else if (piece.startsWith('`') && piece.endsWith('`') && piece.length > 2) parts.push({ kind: 'code', text: piece.slice(1, -1) });
    else if ((match = /^\{\{(fig|tbl):([a-z0-9-]+)\}\}$/.exec(piece))) {
      const kind = match[1] === 'fig' ? 'figure' : 'table';
      const n = index.numbers[kind].get(match[2]);
      if (!n) fail(`Reference to unknown ${kind} "${match[2]}".`);
      parts.push({ kind: 'link', text: `${kind === 'figure' ? 'Figure' : 'Table'} ${n}`, anchor: `${kind === 'figure' ? 'fig' : 'tbl'}_${n}` });
    } else if ((match = /^\[([^\]]+)\]\((https?:[^)\s]+)\)$/.exec(piece))) parts.push({ kind: 'url', text: match[1], url: match[2] });
    else if (/^N?FR-\d{3}$/.test(piece) || /^UC-\d{2}$/.test(piece)) {
      if (!index.ids.has(piece)) fail(`Reference to unknown identifier ${piece}.`);
      parts.push({ kind: 'link', text: piece, anchor: piece.replace('-', '_') });
    } else if ((match = /^Sections? (\d+(?:\.\d+)*)$/.exec(piece))) {
      if (!index.sections.has(match[1])) fail(`Reference to unknown section ${match[1]}.`);
      parts.push({ kind: 'link', text: piece, anchor: `sec_${match[1].replace(/\./g, '_')}` });
    } else parts.push({ kind: 'text', text: piece });
  }
  return parts;
}

// ------------------------------------------------------------------------------------------------ Markdown

function toMarkdown(index, meta) {
  const inline = (text) => tokens(text, index).map((part) => (
    part.kind === 'bold' ? `**${part.text}**` : part.kind === 'italic' ? `*${part.text}*` : part.kind === 'code' ? `\`${part.text}\`` : part.kind === 'url' ? `[${part.text}](${part.url})` : part.text)).join('');
  const cell = (value) => (Array.isArray(value) ? value.map(inline).join('<br>') : inline(value?.v ?? value)).replace(/\|/g, '\\|');
  const out = [`<!-- Generated by Scripts/DocTools/srs/build-srs.js from Documentation/SRS/Sources. Do not edit by hand. -->`, ''];
  for (const line of meta.cover) out.push(line, '');
  for (const block of blocks) {
    switch (block.t) {
      case 'h': out.push(`${'#'.repeat(block.level)} ${block.text}`, ''); break;
      case 'front': out.push(`# ${block.text}`, ''); break;
      case 'p': out.push(block.note ? `> ${inline(block.text)}` : inline(block.text), ''); break;
      case 'ul': block.items.forEach((item) => out.push(`- ${inline(item)}`)); out.push(''); break;
      case 'ol': block.items.forEach((item, i) => out.push(`${i + 1}. ${inline(item)}`)); out.push(''); break;
      case 'code': out.push('```csharp', ...block.lines, '```', ''); break;
      case 'toc': out.push(block.kind === 'contents' ? '*The table of contents, the list of figures and the list of tables are generated in the DOCX and PDF editions.*' : '', ''); break;
      case 'figure': out.push(`![${block.caption}](${block.file.replace(/\\/g, '/')})`, '', `**Figure ${block.n}: ${block.caption}**`, ''); break;
      case 'table':
        out.push(`**Table ${block.n}: ${block.caption}**`, '', `| ${block.head.map(cell).join(' | ')} |`, `|${block.head.map(() => '---').join('|')}|`);
        block.rows.forEach((row) => out.push(`| ${row.map(cell).join(' | ')} |`));
        out.push('');
        break;
      case 'card':
        if (block.title) out.push(`**${block.title}**`, '');
        out.push('| Field | Value |', '|---|---|');
        block.rows.forEach((row) => { for (let i = 0; i < row.length; i += 2) out.push(`| ${row[i]} | ${cell(row[i + 1])} |`); });
        out.push('');
        break;
      default: break;
    }
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n');
}

// ------------------------------------------------------------------------------------------------ DOCX

const FONT = 'Calibri';
const MONO = 'Consolas';
const NAVY = '1F3864';
const BLUE = '1F4E9E';
const HEAD_FILL = 'DCE6F5';
const ZEBRA = 'F5F8FC';
const GRID = 'A9B4C4';
const A4 = { width: 11906, height: 16838 };
const MARGIN = 1134; // 2 cm
const WIDTH = { portrait: A4.width - 2 * MARGIN, landscape: A4.height - 2 * MARGIN };
const PX = { portrait: { w: 640, h: 800 }, landscape: { w: 968, h: 520 } };

function runs(text, index, base = {}) {
  return tokens(text, index).map((part) => {
    if (part.kind === 'bold') return new D.TextRun({ ...base, text: part.text, bold: true });
    if (part.kind === 'italic') return new D.TextRun({ ...base, text: part.text, italics: true });
    if (part.kind === 'code') return new D.TextRun({ ...base, text: part.text, font: MONO, size: (base.size ?? 22) - 2 });
    if (part.kind === 'url') return new D.ExternalHyperlink({ link: part.url, children: [new D.TextRun({ ...base, text: part.text, color: BLUE, underline: {} })] });
    if (part.kind === 'link') return new D.InternalHyperlink({ anchor: part.anchor, children: [new D.TextRun({ ...base, text: part.text, color: BLUE })] });
    return new D.TextRun({ ...base, text: part.text });
  });
}

function cellParagraphs(value, index, options) {
  const base = { size: options.size, bold: options.bold, color: options.color, font: options.mono || value?.mono ? MONO : FONT };
  const texts = Array.isArray(value) ? value : String(value?.v ?? value ?? '').split('\n');
  return texts.map((text) => new D.Paragraph({
    children: runs(text, index, base), keepNext: options.keepNext, keepLines: true,
    spacing: { before: 20, after: 20 }, alignment: options.center ? D.AlignmentType.CENTER : D.AlignmentType.LEFT,
  }));
}

const border = { style: D.BorderStyle.SINGLE, size: 4, color: GRID };
const borders = { top: border, bottom: border, left: border, right: border };

function tableCell(value, width, index, options = {}) {
  return new D.TableCell({
    width: { size: width, type: D.WidthType.DXA }, borders, columnSpan: options.span,
    verticalAlign: D.VerticalAlign.TOP,
    shading: options.fill ? { type: D.ShadingType.CLEAR, color: 'auto', fill: options.fill } : undefined,
    margins: { top: 40, bottom: 40, left: 80, right: 80 },
    children: cellParagraphs(value, index, options),
  });
}

function columnWidths(weights, total) {
  const sum = weights.reduce((a, b) => a + b, 0);
  const widths = weights.map((weight) => Math.floor((total * weight) / sum));
  widths[widths.length - 1] += total - widths.reduce((a, b) => a + b, 0);
  return widths;
}

function dataTable(block, index, orientation) {
  const total = WIDTH[orientation];
  const widths = columnWidths(block.widths ?? block.head.map(() => 1), total);
  const size = block.size ? Math.round(block.size * 2) : 17; // given in points, used in half-points
  const head = new D.TableRow({
    tableHeader: true, cantSplit: true,
    children: block.head.map((text, i) => tableCell(text, widths[i], index, { size, bold: true, fill: HEAD_FILL, color: NAVY, keepNext: true })),
  });
  const body = block.rows.map((row, r) => new D.TableRow({
    cantSplit: !block.splitRows,
    children: row.map((value, i) => tableCell(value, widths[i], index, {
      size, fill: r % 2 === 1 ? ZEBRA : undefined, bold: i === 0 && block.boldFirst, mono: block.mono?.includes(i),
    })),
  }));
  return new D.Table({ width: { size: total, type: D.WidthType.DXA }, columnWidths: widths, layout: D.TableLayoutType.FIXED, rows: [head, ...body] });
}

// A requirement or use case card: a title row and label/value rows. A row may hold one pair or two pairs.
function cardTable(block, index, orientation) {
  const total = WIDTH[orientation];
  const widths = columnWidths([19, 31, 19, 31], total);
  const size = 17;
  const title = block.title && new D.TableRow({
    cantSplit: true, tableHeader: true,
    children: [new D.TableCell({
      width: { size: total, type: D.WidthType.DXA }, columnSpan: 4, borders,
      shading: { type: D.ShadingType.CLEAR, color: 'auto', fill: NAVY }, margins: { top: 60, bottom: 60, left: 80, right: 80 },
      children: [new D.Paragraph({
        keepNext: true, spacing: { before: 20, after: 20 },
        children: [new D.Bookmark({ id: block.bookmark, children: [new D.TextRun({ text: block.title, bold: true, color: 'FFFFFF', size: 19 })] })],
      })],
    })],
  });
  const bodyRows = block.rows.map((row, r) => {
    const keepNext = r < block.rows.length - 1;
    const label = (text, width) => tableCell(text, width, index, { size, bold: true, fill: HEAD_FILL, color: NAVY, keepNext });
    const cells = row.length === 4
      ? [label(row[0], widths[0]), tableCell(row[1], widths[1], index, { size, keepNext }), label(row[2], widths[2]), tableCell(row[3], widths[3], index, { size, keepNext })]
      : [label(row[0], widths[0]), tableCell(row[1], widths[1] + widths[2] + widths[3], index, { size, keepNext, span: 3 })];
    return new D.TableRow({ cantSplit: true, children: cells });
  });
  const rows = block.title ? [title, ...bodyRows] : bodyRows;
  return new D.Table({ width: { size: total, type: D.WidthType.DXA }, columnWidths: widths, layout: D.TableLayoutType.FIXED, rows });
}

function caption(label, block, index, above) {
  return new D.Paragraph({
    style: 'Caption', keepNext: above || block.keepNext, alignment: D.AlignmentType.CENTER, spacing: { before: above ? 200 : 80, after: above ? 80 : 240 },
    children: [
      new D.Bookmark({ id: `${label === 'Figure' ? 'fig' : 'tbl'}_${block.n}`, children: [new D.TextRun({ text: `${label} `, bold: true }), new D.SequentialIdentifier(label)] }),
      new D.TextRun({ text: ': ', bold: true }),
      ...runs(block.caption, index, {}),
    ],
  });
}

async function figureParagraphs(block, index, orientation) {
  const file = path.join(srsDir, block.file);
  if (!fs.existsSync(file)) { fail(`Figure file ${block.file} does not exist.`); return []; }
  const meta = await sharp(file).metadata();
  const limit = PX[orientation];
  // width is a percentage of the text width, maxHeight is given in millimetres (96 pixels per inch).
  const maxWidth = limit.w * ((block.width ?? 100) / 100);
  const maxHeight = Math.min(limit.h, block.maxHeight ? (block.maxHeight * 96) / 25.4 : limit.h);
  const natural = meta.width / (block.density ?? 2); // the pictures are rendered at twice their display size
  const scale = Math.min(maxWidth / natural, maxHeight / (meta.height / (block.density ?? 2)), block.upscale ? 10 : 1);
  const width = Math.round(natural * scale);
  const height = Math.round((meta.height / (block.density ?? 2)) * scale);
  return [
    new D.Paragraph({
      keepNext: true, alignment: D.AlignmentType.CENTER, spacing: { before: 160, after: 0 },
      children: [new D.ImageRun({
        type: 'png', data: fs.readFileSync(file), transformation: { width, height },
        altText: { title: `Figure ${block.n}`, description: block.caption, name: path.basename(block.file) },
        outline: block.frame ? { type: 'solidFill', solidFillType: 'rgb', value: GRID, width: 6350 } : undefined,
      })],
    }),
    caption('Figure', block, index, false),
  ];
}

function headerFooter(orientation) {
  const right = WIDTH[orientation];
  const tab = [{ type: D.TabStopType.RIGHT, position: right }];
  const small = { size: 16, color: '5B6472', font: FONT };
  return {
    headers: { default: new D.Header({ children: [new D.Paragraph({
      tabStops: tab, spacing: { after: 120 }, border: { bottom: { style: D.BorderStyle.SINGLE, size: 6, color: NAVY, space: 4 } },
      children: [new D.TextRun({ ...small, text: 'RefactorIQ — Software Requirements Specification' }), new D.TextRun({ ...small, text: '\tBaşkent University · Software Engineering' })],
    })] }) },
    footers: { default: new D.Footer({ children: [new D.Paragraph({
      tabStops: tab, border: { top: { style: D.BorderStyle.SINGLE, size: 4, color: GRID, space: 4 } },
      children: [new D.TextRun({ ...small, text: 'Document Version 1.0 · Academic Year 2026–2027' }), new D.TextRun({ ...small, children: ['\tPage ', D.PageNumber.CURRENT] })],
    })] }) },
  };
}

function coverChildren(meta) {
  const centered = (text, size, options = {}) => new D.Paragraph({
    alignment: D.AlignmentType.CENTER, spacing: { before: options.before ?? 0, after: options.after ?? 120 },
    children: [new D.TextRun({ text, size, bold: options.bold, color: options.color ?? NAVY, font: FONT, allCaps: options.caps })],
  });
  const rule = (before, after) => new D.Paragraph({ spacing: { before, after }, border: { bottom: { style: D.BorderStyle.SINGLE, size: 18, color: NAVY, space: 1 } }, children: [] });
  const widths = columnWidths([38, 62], 6400);
  const row = ([label, value]) => new D.TableRow({ children: [
    tableCell(label, widths[0], { numbers: {}, ids: new Set(), sections: new Set() }, { size: 22, bold: true, fill: HEAD_FILL, color: NAVY }),
    tableCell(value, widths[1], { numbers: {}, ids: new Set(), sections: new Set() }, { size: 22 }),
  ] });
  return [
    centered(meta.university, 36, { bold: true, before: 900, caps: true }),
    centered(meta.department, 28, {}),
    centered(meta.course, 28, { after: 0 }),
    rule(300, 700),
    centered('SOFTWARE REQUIREMENTS SPECIFICATION', 40, { bold: true, after: 500 }),
    centered(meta.product, 72, { bold: true, color: '2F6FEB', after: 160 }),
    centered(meta.subtitle, 30, { after: 0 }),
    rule(700, 800),
    new D.Table({ width: { size: 6400, type: D.WidthType.DXA }, columnWidths: widths, alignment: D.AlignmentType.CENTER, layout: D.TableLayoutType.FIXED, rows: meta.fields.map(row) }),
    centered(meta.date, 24, { before: 900, color: '5B6472' }),
  ];
}

async function toDocx(index, meta) {
  const sections = [];
  let orientation = 'portrait';
  let children = [];
  let listInstance = 0;
  let bodyStarted = false;
  let frontMatter = true;

  const page = (kind, extra = {}) => ({
    size: { width: A4.width, height: A4.height, orientation: kind === 'landscape' ? D.PageOrientation.LANDSCAPE : D.PageOrientation.PORTRAIT },
    margin: { top: MARGIN + 200, bottom: MARGIN + 100, left: MARGIN, right: MARGIN, header: 600, footer: 500 },
    ...extra,
  });
  const flush = () => {
    if (children.length === 0) return;
    const numbering = frontMatter
      ? { pageNumbers: sections.length === 1 ? { start: 1, formatType: D.NumberFormat.LOWER_ROMAN } : { formatType: D.NumberFormat.LOWER_ROMAN } }
      : { pageNumbers: bodyStarted ? { formatType: D.NumberFormat.DECIMAL } : { start: 1, formatType: D.NumberFormat.DECIMAL } };
    if (!frontMatter) bodyStarted = true;
    sections.push({ properties: { page: page(orientation, numbering) }, ...headerFooter(orientation), children });
    children = [];
  };

  sections.push({ properties: { page: page('portrait') }, children: coverChildren(meta) });

  for (const block of blocks) {
    switch (block.t) {
      case 'orientation': flush(); orientation = block.value; break;
      case 'break': children.push(new D.Paragraph({ children: [new D.PageBreak()] })); break;
      case 'front':
        children.push(new D.Paragraph({ style: 'FrontHeading', pageBreakBefore: children.length > 0, children: [new D.TextRun({ text: block.text })] }));
        break;
      case 'toc': {
        const options = block.kind === 'contents' ? { hyperlink: true, headingStyleRange: '1-3' } : { hyperlink: true, captionLabelIncludingNumbers: block.kind === 'figures' ? 'Figure' : 'Table' };
        children.push(new D.TableOfContents(block.kind, options));
        break;
      }
      case 'h': {
        const number = numberOfHeading(block.text);
        if (block.level === 1 && frontMatter && number === '1') { flush(); frontMatter = false; }
        const text = new D.TextRun({ text: block.text });
        children.push(new D.Paragraph({
          heading: [D.HeadingLevel.HEADING_1, D.HeadingLevel.HEADING_2, D.HeadingLevel.HEADING_3][block.level - 1],
          pageBreakBefore: block.level === 1 && children.length > 0,
          children: [number ? new D.Bookmark({ id: `sec_${number.replace(/\./g, '_')}`, children: [text] }) : new D.Bookmark({ id: `h_${slug(block.text).slice(0, 30)}`, children: [text] })],
        }));
        break;
      }
      case 'p':
        children.push(new D.Paragraph({
          children: runs(block.text, index, block.note ? { italics: true, color: '3B4453' } : {}),
          // Long unbreakable identifiers would leave rivers of white space in a justified line.
          alignment: /`[^`\s]{34,}`/.test(block.text) ? D.AlignmentType.LEFT : D.AlignmentType.JUSTIFIED, spacing: { after: 140, line: 276 },
          keepNext: block.keepNext,
          indent: block.note ? { left: 300 } : undefined,
          border: block.note ? { left: { style: D.BorderStyle.SINGLE, size: 18, color: '2F6FEB', space: 8 } } : undefined,
        }));
        break;
      case 'ul':
        block.items.forEach((item) => children.push(new D.Paragraph({ children: runs(item, index), numbering: { reference: 'bullets', level: 0 }, spacing: { after: 60 } })));
        children.push(new D.Paragraph({ spacing: { after: 60 }, children: [] }));
        break;
      case 'ol':
        listInstance += 1;
        block.items.forEach((item) => children.push(new D.Paragraph({ children: runs(item, index), numbering: { reference: 'numbers', level: 0, instance: listInstance }, spacing: { after: 60 } })));
        children.push(new D.Paragraph({ spacing: { after: 60 }, children: [] }));
        break;
      case 'code':
        block.lines.forEach((line, i) => children.push(new D.Paragraph({
          keepLines: true, keepNext: i < block.lines.length - 1,
          shading: { type: D.ShadingType.CLEAR, color: 'auto', fill: 'F3F4F6' }, indent: { left: 200, right: 200 },
          spacing: { before: i === 0 ? 80 : 0, after: i === block.lines.length - 1 ? 160 : 0 },
          children: [new D.TextRun({ text: line.length ? line : ' ', font: MONO, size: 17 })],
        })));
        break;
      case 'table':
        children.push(caption('Table', block, index, true), dataTable(block, index, orientation), new D.Paragraph({ spacing: { after: 160 }, children: [] }));
        break;
      case 'card':
        children.push(cardTable(block, index, orientation), new D.Paragraph({ spacing: { after: 120 }, children: [] }));
        break;
      case 'figure':
        children.push(...await figureParagraphs(block, index, orientation));
        break;
      default: throw new Error(`Unknown block ${block.t}`);
    }
  }
  flush();

  const heading = (size, before, after) => ({ run: { font: FONT, size, bold: true, color: NAVY }, paragraph: { spacing: { before, after }, keepNext: true } });
  return new D.Document({
    title: meta.title, subject: meta.subtitle, creator: meta.author, description: 'Software Requirements Specification', keywords: 'SRS, RefactorIQ, static analysis, refactoring',
    features: { updateFields: false },
    styles: {
      default: {
        document: { run: { font: FONT, size: 22 }, paragraph: { spacing: { after: 120 } } },
        heading1: heading(34, 0, 240), heading2: heading(27, 320, 140), heading3: heading(23, 240, 100),
      },
      paragraphStyles: [
        { id: 'Caption', name: 'Caption', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { size: 19, color: NAVY, font: FONT }, paragraph: { alignment: D.AlignmentType.CENTER } },
        { id: 'FrontHeading', name: 'Front Heading', basedOn: 'Normal', next: 'Normal', run: { size: 34, bold: true, color: NAVY, font: FONT }, paragraph: { spacing: { before: 0, after: 240 }, keepNext: true } },
      ],
    },
    numbering: { config: [
      { reference: 'bullets', levels: [{ level: 0, format: D.LevelFormat.BULLET, text: '•', alignment: D.AlignmentType.LEFT, style: { paragraph: { indent: { left: 540, hanging: 270 } } } }] },
      { reference: 'numbers', levels: [{ level: 0, format: D.LevelFormat.DECIMAL, text: '%1.', alignment: D.AlignmentType.LEFT, style: { paragraph: { indent: { left: 540, hanging: 320 } } } }] },
    ] },
    sections,
  });
}

// ------------------------------------------------------------------------------------------------ main

async function main() {
  const evidence = loadEvidence(process.argv[2]);
  const e2eTitles = loadEndToEndTitles();
  const rules = loadRules();
  const schema = loadSchema();
  checkModel(evidence, e2eTitles);

  // A few lines of a real source file, starting at the first line that matches the pattern.
  const snippet = (file, pattern, count) => {
    const lines = read(file).split(/\r?\n/);
    const start = lines.findIndex((line) => pattern.test(line));
    if (start < 0) { fail(`Snippet ${pattern} not found in ${file}.`); return ''; }
    const taken = lines.slice(start, start + count);
    const indent = Math.min(...taken.filter((line) => line.trim()).map((line) => line.length - line.trimStart().length));
    return taken.map((line) => line.slice(indent)).join('\n');
  };
  const context = { ...api, snippet, requirements, useCases: useCaseModel.useCases, actors: useCaseModel.actors, rules, schema, evidence, e2eTitles, exists, read, fail };
  const meta = buildContent(context);
  // A paragraph that introduces a requirement table, and a figure that is described by a table, stay with it.
  blocks.forEach((block, i) => {
    const next = blocks[i + 1];
    if (next?.t === 'card' && (block.t === 'p' ? next.title : block.t === 'figure' && !next.title)) block.keepNext = true;
    if (block.t === 'p' && next?.t === 'figure') block.keepNext = true;
  });

  const { numbers, sections, figures, tables } = numberBlocks();
  const ids = new Set([...requirements.functional, ...requirements.nonFunctional, ...useCaseModel.useCases].map((item) => item.id));
  const index = { numbers, sections, ids };

  const markdown = toMarkdown(index, meta);
  const document = await toDocx(index, meta);

  const cards = blocks.filter((block) => block.t === 'card' && block.title).length;
  const screenshots = blocks.filter((block) => block.t === 'figure' && block.file.startsWith('Screenshots')).length;
  const statusCount = (status) => [...requirements.functional, ...requirements.nonFunctional].filter((requirement) => requirement.status === status).length;
  const report = [
    'RefactorIQ SRS - consistency report (written by Scripts/DocTools/srs/build-srs.js)',
    `Evidence folder            : Evidence/${evidence.run} (${evidence.total} tests, all passed)`,
    `Functional requirements    : ${requirements.functional.length}`,
    `Non-functional requirements: ${requirements.nonFunctional.length}`,
    `Use cases                  : ${useCaseModel.useCases.length}`,
    `Rules read from the code   : ${rules.length} (${rules.filter((rule) => rule.autoFix).length} with an automatic fix)`,
    `Captioned tables           : ${tables}`,
    `Requirement and use case cards: ${cards}`,
    `Figures                    : ${figures} (${figures - screenshots} diagrams, ${screenshots} application screenshots)`,
    `Traceability               : ${statusCount('Verified')} Verified, ${statusCount('Partially Verified')} Partially Verified, ${statusCount('Manually Verified')} Manually Verified, ${statusCount('Not Verified')} Not Verified`,
    '',
    'Checks: identifiers unique and consecutive; every FR names existing use cases and every use case lists',
    'the same FRs back; every use case has at least one FR; every source file, test class, test method,',
    'end-to-end scenario and evidence step named in the traceability matrix exists; every figure file exists;',
    'every reference to a figure, table, section, FR, NFR or UC in the text resolves.',
    '',
    problems.length ? `FAILED - ${problems.length} problem(s):` : 'Result: PASSED - no broken reference.',
    ...problems.map((problem) => `  - ${problem}`),
  ].join('\n');
  fs.writeFileSync(path.join(sourcesDir, 'consistency-report.txt'), `${report}\n`, 'utf8');
  console.log(report);
  if (problems.length) { process.exitCode = 1; return; }

  fs.writeFileSync(path.join(srsDir, 'RefactorIQ_SRS.md'), markdown, 'utf8');
  fs.writeFileSync(path.join(srsDir, 'RefactorIQ_SRS.docx'), await D.Packer.toBuffer(document));
  console.log('written Documentation/SRS/RefactorIQ_SRS.md and RefactorIQ_SRS.docx');
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
