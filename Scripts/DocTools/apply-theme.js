// pptxgenjs writes the two theme fonts of a deck but always Office's own colour palette.
// This step puts the deck's palette and name into ppt/theme/theme1.xml, so that every scheme
// colour used on the slides (text, background, accent 1-6) resolves to the RefactorIQ colours
// and the whole deck can be restyled in PowerPoint from one place.
const fs = require('fs');
const JSZip = require('jszip');

const THEME_PART = 'ppt/theme/theme1.xml';
const SLOTS = ['dk1', 'lt1', 'dk2', 'lt2', 'accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6', 'hlink', 'folHlink'];

async function applyTheme(file, theme) {
  if (!/^[A-Za-z0-9 ]+$/.test(theme.name ?? '')) throw new Error('The theme name must be plain letters, digits and spaces.');
  for (const slot of SLOTS) {
    if (!/^[0-9A-Fa-f]{6}$/.test(theme.colors[slot] ?? '')) throw new Error(`Theme colour "${slot}" must be six hex digits.`);
  }

  const zip = await JSZip.loadAsync(fs.readFileSync(file));
  const part = zip.file(THEME_PART);
  if (!part) throw new Error(`${file} has no ${THEME_PART}.`);
  const original = await part.async('string');

  const scheme = `<a:clrScheme name="${theme.name}">`
    + SLOTS.map((slot) => `<a:${slot}><a:srgbClr val="${theme.colors[slot].toUpperCase()}"/></a:${slot}>`).join('')
    + '</a:clrScheme>';
  const colourBlock = /<a:clrScheme\b[\s\S]*?<\/a:clrScheme>/;
  if (!colourBlock.test(original)) throw new Error('The theme has no colour scheme to replace.');

  const updated = original
    .replace(colourBlock, scheme)
    .replace(/(<a:theme\b[^>]*?\bname=")[^"]*(")/, `$1${theme.name}$2`)
    .replace(/(<a:fontScheme\b[^>]*?\bname=")[^"]*(")/, `$1${theme.name}$2`);

  // Copy the parts into a fresh archive: pptxgenjs leaves empty folder entries (ppt/charts, ...) behind.
  const result = new JSZip();
  for (const [name, entry] of Object.entries(zip.files)) {
    if (entry.dir) continue;
    result.file(name, name === THEME_PART ? updated : await entry.async('nodebuffer'), { createFolders: false });
  }
  fs.writeFileSync(file, await result.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }));
}

module.exports = { applyTheme };
