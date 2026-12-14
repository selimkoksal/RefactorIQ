// Draws the UML use case diagram of the requirements specification from Documentation/SRS/Sources/usecases.js
// and writes it as SVG and PNG. Usage: node usecase-diagram.js
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');

const repo = path.resolve(__dirname, '..', '..', '..');
const folder = path.join(repo, 'Documentation', 'SRS', 'Diagrams');
const { useCases } = require(path.join(repo, 'Documentation', 'SRS', 'Sources', 'usecases.js'));

const W = 1560;
const ROW = 74;
const TOP = 120;
const COL_A = 610;   // use cases an actor starts
const COL_B = 1080;  // included / extending use cases and the administrator's use case
const RX = 170;
const RY = 27;
const INK = '#0F172A';
const LINE = '#475569';
const FILL = '#E8F0FE';
const EDGE = '#2F6FEB';

const columnA = ['UC-01', 'UC-02', 'UC-04', 'UC-03', 'UC-05', 'UC-07', 'UC-08', 'UC-09', 'UC-10', 'UC-12', 'UC-13', 'UC-15', 'UC-16', 'UC-17'];
const rowOf = new Map(columnA.map((id, index) => [id, index]));
const position = new Map(columnA.map((id, index) => [id, { x: COL_A, y: TOP + index * ROW }]));
const yOf = (id) => position.get(id).y;
position.set('UC-06', { x: COL_B, y: yOf('UC-07') });
position.set('UC-11', { x: COL_B, y: (yOf('UC-09') + yOf('UC-10')) / 2 });
position.set('UC-14', { x: COL_B, y: yOf('UC-13') });
position.set('UC-18', { x: COL_B, y: yOf('UC-17') });

for (const useCase of useCases) {
  if (!position.has(useCase.id)) throw new Error(`Use case ${useCase.id} has no place in the diagram.`);
}
if (rowOf.size + 4 !== useCases.length) throw new Error('The diagram layout does not cover every use case exactly once.');

const H = TOP + columnA.length * ROW + 150;
const actorAt = {
  Guest: { x: 130, y: TOP + 1 * ROW },
  'Registered User': { x: 130, y: TOP + 8.5 * ROW },
  Administrator: { x: W - 110, y: yOf('UC-17') - 10 },
};

const out = [];
const esc = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const text = (x, y, value, extra = '') => out.push(`<text x="${x}" y="${y}" ${extra}>${esc(value)}</text>`);

function actor(name, { x, y }) {
  out.push(`<g stroke="${INK}" stroke-width="2.2" fill="none">`
    + `<circle cx="${x}" cy="${y - 34}" r="13" fill="#FFFFFF"/>`
    + `<line x1="${x}" y1="${y - 21}" x2="${x}" y2="${y + 14}"/>`
    + `<line x1="${x - 24}" y1="${y - 6}" x2="${x + 24}" y2="${y - 6}"/>`
    + `<line x1="${x}" y1="${y + 14}" x2="${x - 18}" y2="${y + 44}"/>`
    + `<line x1="${x}" y1="${y + 14}" x2="${x + 18}" y2="${y + 44}"/></g>`);
  text(x, y + 68, name, 'text-anchor="middle" font-size="18" font-weight="600"');
}

// Where a straight line from (x0, y0) to the centre of an ellipse meets its border.
function borderPoint(cx, cy, x0, y0) {
  const dx = x0 - cx;
  const dy = y0 - cy;
  const scale = 1 / Math.sqrt((dx * dx) / (RX * RX) + (dy * dy) / (RY * RY));
  return { x: cx + dx * scale, y: cy + dy * scale };
}

function association(actorName, id) {
  const from = actorAt[actorName];
  const to = position.get(id);
  const startX = from.x + (to.x > from.x ? 30 : -30);
  // The line ends at the side of the ellipse that faces the actor, so it never runs behind another use case.
  const endX = to.x > from.x ? to.x - RX : to.x + RX;
  out.push(`<line x1="${startX}" y1="${from.y}" x2="${endX}" y2="${to.y}" stroke="${LINE}" stroke-width="1.6"/>`);
}

function dependency(fromId, toId, label) {
  const a = position.get(fromId);
  const b = position.get(toId);
  const start = borderPoint(a.x, a.y, b.x, b.y);
  const end = borderPoint(b.x, b.y, a.x, a.y);
  out.push(`<line x1="${start.x.toFixed(1)}" y1="${start.y.toFixed(1)}" x2="${end.x.toFixed(1)}" y2="${end.y.toFixed(1)}" `
    + `stroke="${LINE}" stroke-width="1.6" stroke-dasharray="7 5" marker-end="url(#open)"/>`);
  text((start.x + end.x) / 2, (start.y + end.y) / 2 - 8, label, 'text-anchor="middle" font-size="14" font-style="italic" fill="#334155"');
}

out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Segoe UI, Arial, sans-serif" fill="${INK}">`);
out.push('<defs>'
  + `<marker id="open" markerWidth="14" markerHeight="12" refX="12" refY="6" orient="auto"><path d="M1,1 L12,6 L1,11" fill="none" stroke="${LINE}" stroke-width="1.6"/></marker>`
  + `<marker id="hollow" markerWidth="18" markerHeight="16" refX="16" refY="8" orient="auto"><path d="M1,1 L16,8 L1,15 Z" fill="#FFFFFF" stroke="${INK}" stroke-width="1.6"/></marker>`
  + '</defs>');
out.push(`<rect width="${W}" height="${H}" fill="#FFFFFF"/>`);

// System boundary.
const left = COL_A - RX - 60;
const right = COL_B + RX + 50;
out.push(`<rect x="${left}" y="34" width="${right - left}" height="${H - 34 - 96}" rx="6" fill="#FAFBFD" stroke="${INK}" stroke-width="2"/>`);
text((left + right) / 2, 68, 'RefactorIQ', 'text-anchor="middle" font-size="22" font-weight="700"');

// Associations first, so the ellipses cover the line ends.
const includedIds = new Set(useCases.flatMap((useCase) => useCase.includes ?? []));
for (const useCase of useCases) {
  if (includedIds.has(useCase.id) || useCase.extends) continue;
  const starters = useCase.actors.filter((name) => name !== 'Administrator' || useCase.actors.length === 1);
  for (const name of starters) association(name, useCase.id);
}
for (const useCase of useCases) {
  for (const target of useCase.includes ?? []) dependency(useCase.id, target, '«include»');
  if (useCase.extends) dependency(useCase.id, useCase.extends, '«extend»');
}

for (const useCase of useCases) {
  const { x, y } = position.get(useCase.id);
  out.push(`<ellipse cx="${x}" cy="${y}" rx="${RX}" ry="${RY}" fill="${FILL}" stroke="${EDGE}" stroke-width="1.8"/>`);
  text(x, y + 6, `${useCase.id}  ${useCase.name}`, 'text-anchor="middle" font-size="16"');
}

for (const [name, place] of Object.entries(actorAt)) actor(name, place);

// Generalisation: an administrator is a registered user. Drawn below the system boundary.
const admin = actorAt.Administrator;
const user = actorAt['Registered User'];
const lane = H - 46;
out.push(`<path d="M${admin.x},${admin.y + 78} L${admin.x},${lane} L${user.x},${lane} L${user.x},${user.y + 80}" fill="none" stroke="${INK}" stroke-width="1.8" marker-end="url(#hollow)"/>`);
text((admin.x + user.x) / 2, lane - 10, 'An Administrator is a Registered User (generalisation)', 'text-anchor="middle" font-size="14" fill="#334155"');
out.push('</svg>');

const svg = out.join('\n');
const base = path.join(folder, 'd02-use-case');
fs.writeFileSync(`${base}.svg`, svg, 'utf8');
sharp(Buffer.from(svg), { density: 144 }).png().toFile(`${base}.png`).then((info) => {
  console.log(`ok   d02-use-case.svg  ${info.width}x${info.height}`);
}, (error) => { console.error(error); process.exitCode = 1; });
