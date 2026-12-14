// Renders every Documentation/diagrams/*.mmd file to SVG and PNG with Mermaid in the locally installed Chrome.
// Usage: node render-diagrams.mjs [png scale] [folder relative to the repository, default Documentation/diagrams]
// Mermaid comes from this folder's node_modules; Playwright is the copy the front end already uses for its
// end-to-end tests, so no second browser driver is installed. Nothing is downloaded while rendering.
import { createRequire } from 'node:module';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..', '..');
const folder = process.argv[3] ? path.resolve(root, process.argv[3]) : path.join(root, 'Documentation', 'diagrams');
const scale = Number(process.argv[2] ?? 1.5);

const requireFromFrontend = createRequire(path.join(root, 'RefactorIQ.Presentation', 'package.json'));
const { chromium } = requireFromFrontend('@playwright/test');
const mermaidScript = path.join(import.meta.dirname, 'node_modules', 'mermaid', 'dist', 'mermaid.min.js');

const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 2000, height: 1400 }, deviceScaleFactor: scale });
await page.setContent('<!doctype html><html><body style="margin:0;background:#ffffff"><div id="host" style="display:inline-block;padding:24px"></div></body></html>');
await page.addScriptTag({ path: mermaidScript });
await page.evaluate(() => {
  window.mermaid.initialize({
    startOnLoad: false,
    securityLevel: 'strict',
    theme: 'base',
    // A fixed seed: Mermaid draws its shapes with random curve control points otherwise, and every run
    // would change the files without changing the picture.
    handDrawnSeed: 1,
    deterministicIds: true,
    htmlLabels: false,
    flowchart: { htmlLabels: false, curve: 'basis', nodeSpacing: 40, rankSpacing: 55 },
    sequence: { mirrorActors: false, messageMargin: 34 },
    themeVariables: {
      fontFamily: 'Segoe UI, Arial, sans-serif',
      fontSize: '16px',
      primaryColor: '#E8F0FE',
      primaryBorderColor: '#2F6FEB',
      primaryTextColor: '#0F172A',
      secondaryColor: '#F1F5F9',
      tertiaryColor: '#FFFFFF',
      lineColor: '#475569',
      noteBkgColor: '#FFF7D6',
      noteBorderColor: '#D4A72C',
    },
  });
});

const files = (await readdir(folder)).filter((name) => name.endsWith('.mmd')).sort();
let failed = 0;
for (const [index, file] of files.entries()) {
  const code = await readFile(path.join(folder, file), 'utf8');
  const base = file.slice(0, -4);
  try {
    const svg = await page.evaluate(async ([id, source]) => {
      const result = await window.mermaid.render(id, source);
      const host = document.getElementById('host');
      host.innerHTML = result.svg;
      // Mermaid emits width="100%": give the drawing its natural size so the PNG is sharp.
      const drawing = host.querySelector('svg');
      const [, , width, height] = drawing.getAttribute('viewBox').split(/\s+/).map(Number);
      drawing.style.maxWidth = 'none';
      drawing.setAttribute('width', String(Math.ceil(width)));
      drawing.setAttribute('height', String(Math.ceil(height)));
      return result.svg;
    }, [`d${index}`, code]);
    await writeFile(path.join(folder, `${base}.svg`), svg, 'utf8');
    await page.locator('#host').screenshot({ path: path.join(folder, `${base}.png`) });
    const box = await page.locator('#host svg').boundingBox();
    console.log(`ok   ${file}  ${Math.round(box.width)}x${Math.round(box.height)}`);
  } catch (error) {
    failed += 1;
    console.log(`FAIL ${file}  ${String(error.message).split('\n')[0]}`);
  }
}
await browser.close();
process.exit(failed === 0 ? 0 : 1);
