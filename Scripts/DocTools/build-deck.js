// Builds the Turkish presentation of RefactorIQ (Documentation/RefactorIQ_Sunum.pptx).
// Usage: node build-deck.js <evidence folder name> [output .pptx]
// The test numbers on the slides are read from Evidence/<name>/summary.txt; a run that did not pass
// completely is refused, so the deck can never show numbers that were not produced by a real run.
const fs = require('fs');
const path = require('path');
const pptxgen = require('pptxgenjs');
const React = require('react');
const ReactDOMServer = require('react-dom/server');
const sharp = require('sharp');
const fa = require('react-icons/fa6');
const { applyTheme } = require('./apply-theme.js');

const root = path.resolve(__dirname, '..', '..');
const [evidenceName, outputArgument] = process.argv.slice(2);
if (!evidenceName) {
  console.error('Usage: node build-deck.js <evidence folder name> [output .pptx]');
  process.exit(2);
}
const output = path.resolve(outputArgument ?? path.join(root, 'Documentation', 'RefactorIQ_Sunum.pptx'));
const shots = path.join(root, 'Documentation', 'screenshots');
const diagrams = path.join(root, 'Documentation', 'diagrams');

// ---- real test numbers, read from the evidence summary -------------------------------------
const summary = fs.readFileSync(path.join(root, 'Evidence', evidenceName, 'summary.txt'), 'utf8');
function passed(label) {
  const match = summary.match(new RegExp(label + '\\s+passed (\\d+), failed (\\d+)'));
  if (!match) throw new Error('No result for ' + label);
  if (match[2] !== '0') throw new Error(label + ' has failures; the deck must not show it as green');
  return Number(match[1]);
}
if (!/Overall: PASSED\s*$/.test(summary.trim())) throw new Error('Evidence run did not pass completely');
const tests = {
  unit: passed('Unit tests'),
  integration: passed('Integration tests'),
  architecture: passed('Architecture tests'),
  e2e: passed('End-to-end tests'),
};
tests.total = tests.unit + tests.integration + tests.architecture + tests.e2e;

// ---- theme ----------------------------------------------------------------------------------
const THEME = {
  name: 'RefactorIQ',
  headFontFace: 'Cambria',
  bodyFontFace: 'Calibri',
  colors: {
    dk1: '0B1220', lt1: 'FFFFFF', dk2: '1E293B', lt2: 'EEF2F7',
    accent1: '2563EB', accent2: 'D97706', accent3: '059669', accent4: 'BE123C', accent5: '64748B', accent6: '93C5FD',
    hlink: '2563EB', folHlink: '64748B',
  },
};
const HEX = THEME.colors;
const MONO = 'Courier New';

const pres = new pptxgen();
pres.layout = 'LAYOUT_WIDE';
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
pres.title = 'RefactorIQ - Otomatik Kod Refactoring Aracı';
pres.subject = 'Yazılım mühendisliği dersi proje sunumu';
const C = pres.SchemeColor;

const FOOTER = 'RefactorIQ · Otomatik Kod Refactoring Aracı';
pres.defineSlideMaster({
  title: 'LIGHT',
  background: { color: C.background1 },
  objects: [
    { placeholder: { options: { name: 'title', type: 'title', x: 0.6, y: 0.4, w: 12.13, h: 0.95, fontSize: 36, bold: true, color: C.text1, align: 'left', valign: 'middle', margin: 0 }, text: '' } },
    { text: { text: FOOTER, options: { x: 0.6, y: 6.98, w: 6, h: 0.3, fontSize: 11, color: C.accent5, margin: 0 } } },
  ],
  slideNumber: { x: 12.13, y: 6.98, w: 0.6, h: 0.3, fontSize: 11, color: C.accent5, align: 'right' },
});
pres.defineSlideMaster({
  title: 'DARK',
  background: { color: C.text1 },
  objects: [
    { placeholder: { options: { name: 'title', type: 'title', x: 0.6, y: 0.4, w: 12.13, h: 0.95, fontSize: 36, bold: true, color: C.background1, align: 'left', valign: 'middle', margin: 0 }, text: '' } },
    { text: { text: FOOTER, options: { x: 0.6, y: 6.98, w: 6, h: 0.3, fontSize: 11, color: C.accent6, margin: 0 } } },
  ],
  slideNumber: { x: 12.13, y: 6.98, w: 0.6, h: 0.3, fontSize: 11, color: C.accent6, align: 'right' },
});
pres.defineSlideMaster({ title: 'COVER', background: { color: C.text1 }, objects: [] });

// ---- helpers --------------------------------------------------------------------------------
let shapeCounter = 0;
const name = (prefix) => `${prefix} ${++shapeCounter}`;

function text(slide, value, options) {
  slide.addText(value, Object.assign({ isTextBox: true, margin: 0, valign: 'top', fontSize: 16, color: C.text1, objectName: name('Metin') }, options));
}
function card(slide, x, y, w, h, fill) {
  slide.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: 0.08, fill: { color: fill || C.background2 }, line: { color: fill || C.background2, width: 0 }, objectName: name('Kart') });
}
function code(slide, lines, x, y, w, h, fontSize) {
  card(slide, x, y, w, h, C.text1);
  text(slide, lines.join('\n'), { x: x + 0.22, y: y + 0.16, w: w - 0.44, h: h - 0.32, fontFace: MONO, fontSize: fontSize || 13, color: C.background1, objectName: name('Kod') });
}
function arrow(slide, x1, y1, x2, y2, color) {
  slide.addShape(pres.shapes.LINE, {
    x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1),
    flipH: x2 < x1, flipV: y2 < y1,
    line: { color: color || C.accent5, width: 1.5, endArrowType: 'triangle' }, objectName: name('Ok'),
  });
}
const iconCache = new Map();
async function iconData(Component, hex) {
  const key = Component.name + hex;
  if (!iconCache.has(key)) {
    const svg = ReactDOMServer.renderToStaticMarkup(React.createElement(Component, { color: '#' + hex, size: 256 }));
    const buffer = await sharp(Buffer.from(svg)).resize(256, 256, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
    iconCache.set(key, 'image/png;base64,' + buffer.toString('base64'));
  }
  return iconCache.get(key);
}
async function badge(slide, Component, x, y, size, fill, iconHex) {
  slide.addShape(pres.shapes.OVAL, { x, y, w: size, h: size, fill: { color: fill || C.accent1 }, line: { color: fill || C.accent1, width: 0 }, objectName: name('Rozet') });
  const inner = size * 0.5;
  slide.addImage({ data: await iconData(Component, iconHex || 'FFFFFF'), x: x + (size - inner) / 2, y: y + (size - inner) / 2, w: inner, h: inner, objectName: name('Simge') });
}
function pngSize(file) {
  const header = fs.readFileSync(file).subarray(16, 24);
  return { width: header.readUInt32BE(0), height: header.readUInt32BE(4) };
}
// Places an image inside a box without distortion, centred.
function picture(slide, file, x, y, w, h, alt) {
  const size = pngSize(file);
  const scale = Math.min(w / size.width, h / size.height);
  const width = size.width * scale;
  const height = size.height * scale;
  slide.addImage({ path: file, x: x + (w - width) / 2, y: y + (h - height) / 2, w: width, h: height, altText: alt, objectName: name('Görsel') });
  return { x: x + (w - width) / 2, y: y + (h - height) / 2, w: width, h: height };
}
function bullets(slide, items, options) {
  const runs = items.map((item, index) => ({ text: item, options: { bullet: true, breakLine: index < items.length - 1 } }));
  text(slide, runs, Object.assign({ paraSpaceAfter: 8 }, options));
}
function add(layout, section, title) {
  const slide = pres.addSlide({ masterName: layout, sectionTitle: section });
  if (title) slide.addText(title, { placeholder: 'title' });
  return slide;
}

async function build() {
  // ================================================================== 1. Cover
  pres.addSection({ title: 'Giriş' });
  {
    const slide = add('COVER', 'Giriş');
    await badge(slide, fa.FaCode, 0.8, 0.8, 0.9, C.accent1);
    text(slide, 'RefactorIQ', { x: 0.8, y: 2.0, w: 6.4, h: 1.2, fontSize: 66, bold: true, color: C.background1, fontFace: THEME.headFontFace });
    text(slide, 'Otomatik Kod Refactoring Aracı', { x: 0.8, y: 3.25, w: 6.4, h: 0.6, fontSize: 28, color: C.accent6 });
    text(slide, 'Kod smell\'lerini bulup güvenli ve tekrarlanabilir refactoring önerileri üretmek', { x: 0.8, y: 3.95, w: 6.0, h: 0.9, fontSize: 18, color: C.background2 });
    text(slide, 'Yazılım Mühendisliği dersi projesi', { x: 0.8, y: 6.3, w: 6.4, h: 0.4, fontSize: 16, color: C.accent6 });

    card(slide, 7.7, 1.3, 4.9, 2.25, C.text2);
    text(slide, 'ÖNCE', { x: 7.95, y: 1.45, w: 2, h: 0.3, fontSize: 12, bold: true, color: C.accent6, charSpacing: 2 });
    text(slide, 'if (isActive == true)\n{\n    return true;\n}\nelse { return false; }', { x: 7.95, y: 1.8, w: 4.4, h: 1.65, fontFace: MONO, fontSize: 15, color: C.background1 });
    await badge(slide, fa.FaArrowDown, 9.85, 3.72, 0.6, C.accent1);
    card(slide, 7.7, 4.5, 4.9, 1.2, C.text2);
    text(slide, 'SONRA', { x: 7.95, y: 4.65, w: 2, h: 0.3, fontSize: 12, bold: true, color: C.accent6, charSpacing: 2 });
    text(slide, 'return isActive;', { x: 7.95, y: 5.02, w: 4.4, h: 0.5, fontFace: MONO, fontSize: 15, color: C.background1 });
    text(slide, 'Ön koşulu denetlenmiş · anlamsal olarak karşılaştırılmış · derleyiciyle doğrulanmış', { x: 7.7, y: 5.95, w: 4.9, h: 0.6, fontSize: 13, color: C.accent6 });
    slide.addNotes('Merhaba hocam. Projemin adı RefactorIQ: C# kaynak kodunu çalıştırmadan analiz eden, on iki kod kokusunu (code smell) bulan ve bunlardan sekizini güvenli biçimde kendisi düzelten, tamamen yerelde çalışan bir web uygulaması. Sağdaki örnek aracın yaptığı işin özeti: gereksiz if-else tek satıra iniyor. Sunumda önce problemi ve mimariyi anlatacağım, sonra canlı demo yapacağım, en sonda kodu açıp sorularınızı yanıtlayacağım. Bu slaytta açılacak dosya yok.');
  }

  // ================================================================== 2. Problem and goal
  {
    const slide = add('LIGHT', 'Giriş', 'Problem ve projenin amacı');
    const rows = [
      [fa.FaBug, 'Kod kokuları birikir', 'Gereksiz karşılaştırmalar, uzun metotlar, sihirli sayılar okunabilirliği düşürür ve hata riskini artırır.'],
      [fa.FaUserClock, 'Elle düzeltme yavaş ve tutarsız', 'Her geliştirici farklı düzeltir; gözden kaçan yerler kalır.'],
      [fa.FaTriangleExclamation, 'Körü körüne otomatik düzeltme tehlikeli', 'Metin tabanlı bul-değiştir, tipi bilmeden kodun davranışını bozabilir.'],
    ];
    for (let i = 0; i < rows.length; i++) {
      const y = 1.75 + i * 1.6;
      await badge(slide, rows[i][0], 0.6, y, 0.8, i === 2 ? C.accent2 : C.accent1);
      text(slide, rows[i][1], { x: 1.65, y: y - 0.02, w: 5.2, h: 0.4, fontSize: 20, bold: true });
      text(slide, rows[i][2], { x: 1.65, y: y + 0.42, w: 5.2, h: 0.9, fontSize: 15, color: C.text2 });
    }
    card(slide, 7.4, 1.65, 5.33, 4.9, C.text1);
    text(slide, 'AMAÇ', { x: 7.8, y: 1.95, w: 3, h: 0.35, fontSize: 13, bold: true, color: C.accent6, charSpacing: 3 });
    text(slide, 'C# kodunu çalıştırmadan analiz eden, kokuları bulan ve yalnızca güvenliği doğrulanabilen düzeltmeleri uygulayan bir araç.', { x: 7.8, y: 2.4, w: 4.55, h: 1.9, fontSize: 21, color: C.background1, fontFace: THEME.headFontFace });
    const chips = ['Güvenli', 'Deterministik', 'İdempotent'];
    for (let i = 0; i < chips.length; i++) {
      slide.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 7.8 + i * 1.55, y: 4.75, w: 1.42, h: 0.46, rectRadius: 0.2, fill: { color: C.accent1 }, line: { color: C.accent1, width: 0 }, objectName: name('Etiket') });
      text(slide, chips[i], { x: 7.8 + i * 1.55, y: 4.75, w: 1.42, h: 0.46, fontSize: 13, bold: true, color: C.background1, align: 'center', valign: 'middle' });
    }
    text(slide, 'Güvenliği doğrulanamayan durumda araç düzeltmez; bulguyu gerekçesiyle raporlar.', { x: 7.8, y: 5.45, w: 4.55, h: 0.8, fontSize: 14, color: C.background2 });
    slide.addNotes('Problem üç parçalı. Birincisi, kod kokuları hata değildir ama birikince kodu okumak ve değiştirmek zorlaşır. İkincisi, bunları elle düzeltmek yavaş ve kişiden kişiye değişen bir iştir. Üçüncüsü ve asıl önemli olanı: otomatik düzeltme yapmak kolay, GÜVENLİ otomatik düzeltme yapmak zordur. Örneğin "x == true" ifadesini her yerde "x" yapmak, x bir "bool?" ise kodu bozar. Projenin amacı bu yüzden yalnızca düzeltmek değil; düzeltmenin güvenli olduğunu doğrulayabildiği durumlarda düzeltmek, doğrulayamadığında gerekçesini söyleyip kullanıcıya bırakmak. Üç anahtar kelime: güvenli, deterministik yani aynı girdiye hep aynı sonuç, ve idempotent yani ikinci kez uygulayınca hiçbir şey değişmiyor.');
  }

  // ================================================================== 3. Concepts and rules
  {
    const slide = add('LIGHT', 'Giriş', 'Kod kokusu, refactoring ve on iki kural');
    card(slide, 0.6, 1.65, 4.3, 2.3);
    text(slide, 'Kod kokusu (code smell)', { x: 0.85, y: 1.85, w: 3.8, h: 0.4, fontSize: 18, bold: true });
    text(slide, 'Hata değildir; tasarımın ya da okunabilirliğin zayıfladığını gösteren belirtidir. Tespit etmek bir gözlemdir.', { x: 0.85, y: 2.3, w: 3.8, h: 1.5, fontSize: 15, color: C.text2 });
    card(slide, 0.6, 4.2, 4.3, 2.3);
    text(slide, 'Refactoring', { x: 0.85, y: 4.4, w: 3.8, h: 0.4, fontSize: 18, bold: true });
    text(slide, 'Dış davranışı değiştirmeden kodun iç yapısını iyileştirmektir. Müdahaledir; bu yüzden güvenlik denetimi ister.', { x: 0.85, y: 4.85, w: 3.8, h: 1.5, fontSize: 15, color: C.text2 });

    const header = (value) => ({ text: value, options: { bold: true, color: HEX.lt1, fill: { color: HEX.dk1 }, fontSize: 12 } });
    const fix = { text: 'Tespit + otomatik düzeltme', options: { color: HEX.accent3, bold: true, fontSize: 11.5 } };
    const suggest = { text: 'Tespit + öneri', options: { color: HEX.accent5, fontSize: 11.5 } };
    const cell = (value, mono) => ({ text: value, options: { fontSize: 11.5, fontFace: mono ? MONO : undefined, color: HEX.dk1 } });
    slide.addTable([
      [header('Kod'), header('Kural'), header('Araç ne yapar?')],
      [cell('RF001', true), cell('Redundant Boolean Comparison   x == true'), fix],
      [cell('RF002', true), cell('Redundant If-Else   if (c) return true; else return false;'), fix],
      [cell('RF003', true), cell('Double Negation   !!x'), fix],
      [cell('RF004', true), cell('Long Method   30 satırdan uzun'), suggest],
      [cell('RF005', true), cell('Long Parameter List   4\'ten fazla parametre'), suggest],
      [cell('RF006', true), cell('Magic Number   adsız sayı sabiti'), suggest],
      [cell('RF007', true), cell('Deep Nesting   3\'ten derin iç içe blok'), suggest],
      [cell('RF008', true), cell('Unused Local Variable   int unused = 0;'), fix],
      [cell('RF009', true), cell('Redundant Else   return / throw sonrası else'), fix],
      [cell('RF010', true), cell('Redundant Cast   (int)intDeger'), fix],
      [cell('RF011', true), cell('Unused Using Directive   using System.Text;'), fix],
      [cell('RF012', true), cell('Redundant Parentheses   return (x);'), fix],
    ], { x: 5.3, y: 1.65, w: 7.43, colW: [0.95, 4.08, 2.4], rowH: 0.37, border: { type: 'solid', pt: 0.75, color: 'CBD5E1' }, valign: 'middle', margin: [0.03, 0.1, 0.03, 0.1], objectName: 'Kural tablosu' });
    slide.addNotes('İki kavramı ayırıyorum. Kod kokusu bir gözlemdir, refactoring ise koda müdahaledir. Bu ayrım projedeki en önemli tasarım kararını açıklıyor: on iki kuralın hepsi tespit yapıyor ama yalnızca sekizi otomatik düzeltme yapıyor. Çünkü RF001–RF003 ve RF008–RF012 küçük, yerel ve ön koşulları derleyiciyle denetlenebilen dönüşümler: gereksiz karşılaştırma, kullanılmayan değişken ya da using, gereksiz else, cast ve parantez. O sekiz kuralda bile güvenliği doğrulanamayan bulgu düzeltilmiyor, gerekçesiyle raporlanıyor. Uzun metodu bölmek ya da sihirli sayıya isim vermek ise tasarım kararı gerektirir; orada araç yalnızca öneri sunar. Eşikler koda gömülü değil: AnalysisOptions sınıfından geliyor. Açılacak dosyalar: RefactorIQ.Languages.CSharp/Detectors klasörü ve RefactorIQ.Common/Options/AnalysisOptions.cs.');
  }

  // ================================================================== 4. Technologies
  pres.addSection({ title: 'Mimari ve tasarım' });
  {
    const slide = add('LIGHT', 'Mimari ve tasarım', 'Kullanılan teknolojiler');
    const tiles = [
      [fa.FaServer, '.NET 10 LTS', 'ASP.NET Core Web API'],
      [fa.FaDatabase, 'PostgreSQL 18', 'Ayrı yerel küme, port 5433'],
      [fa.FaTableList, 'EF Core 10 + Npgsql', 'Code First, migration'],
      [fa.FaMagnifyingGlass, 'Microsoft Roslyn', 'C# derleyicisinin analiz API\'si'],
      [fa.FaReact, 'React 19 + TypeScript', 'Vite, Monaco Editor, EN / TR'],
      [fa.FaKey, 'JWT Bearer', 'PasswordHasher ile parola özeti'],
      [fa.FaVial, 'xUnit + Playwright', 'Birim, bütünleşik, mimari, uçtan uca'],
      [fa.FaBook, 'Swagger', 'API\'nin canlı belgesi'],
      [fa.FaTerminal, 'PowerShell betikleri', 'Kur, başlat, durdur, test et'],
    ];
    for (let i = 0; i < tiles.length; i++) {
      const x = 0.6 + (i % 3) * 4.11;
      const y = 1.65 + Math.floor(i / 3) * 1.5;
      card(slide, x, y, 3.91, 1.3);
      await badge(slide, tiles[i][0], x + 0.25, y + 0.3, 0.7, C.accent1);
      text(slide, tiles[i][1], { x: x + 1.15, y: y + 0.24, w: 2.65, h: 0.4, fontSize: 17, bold: true });
      text(slide, tiles[i][2], { x: x + 1.15, y: y + 0.68, w: 2.65, h: 0.5, fontSize: 14, color: C.text2 });
    }
    text(slide, 'Tamamı yerelde çalışır: bulut servisi, ücretli servis ve yapay zekâ API\'si yoktur.', { x: 0.6, y: 6.25, w: 12.13, h: 0.4, fontSize: 15, italic: true, color: C.text2 });
    slide.addNotes('Teknoloji seçimi dersin konularına göre yapıldı. Sunucu tarafı .NET 10 LTS ve ASP.NET Core Web API. Veritabanı PostgreSQL 18; şema EF Core Code First ile, yani C# sınıflarından migration üretilerek oluşturuldu, sağlayıcı Npgsql. Analiz için Roslyn kullanıyorum: bu, C# derleyicisinin kütüphane olarak sunulan hâli. Arayüz React ve TypeScript; kod editörü Monaco ve internetsiz çalışması için yerel paketten yükleniyor. Kimlik için JWT, testler için xUnit ve Playwright var. Sürümler tek yerde sabitlenmiş durumda. Açılacak dosya: Directory.Packages.props.');
  }

  // ================================================================== 5. Layered architecture
  {
    const slide = add('LIGHT', 'Mimari ve tasarım', 'Katmanlı mimari');
    const layers = [
      ['RefactorIQ.Presentation', 'React arayüzü; API ile yalnız HTTP üzerinden konuşur'],
      ['RefactorIQ.WebApi', 'Controller\'lar, JWT, Program.cs (bileşim kökü)'],
      ['RefactorIQ.Business', 'Kullanım senaryoları: analiz, refactoring, kimlik'],
      ['RefactorIQ.DataAccess', 'Repository arayüzleri ve sınıfları, IUnitOfWork'],
      ['RefactorIQ.Data', 'RefactorDbContext, Fluent API, migration\'lar'],
    ];
    const top = 1.6;
    const step = 0.88;
    for (let i = 0; i < layers.length; i++) {
      const y = top + i * step;
      card(slide, 0.6, y, 5.3, 0.68, i === 0 ? C.background2 : C.accent1);
      text(slide, layers[i][0], { x: 0.8, y: y + 0.05, w: 4.9, h: 0.3, fontSize: 15, bold: true, color: i === 0 ? C.text1 : C.background1 });
      text(slide, layers[i][1], { x: 0.8, y: y + 0.36, w: 4.9, h: 0.28, fontSize: 12, color: i === 0 ? C.text2 : C.background1 });
      if (i < layers.length - 1) arrow(slide, 3.25, y + 0.68, 3.25, y + step);
    }
    card(slide, 6.5, top + 2 * step, 2.75, 0.68, C.accent3);
    text(slide, 'Languages.CSharp', { x: 6.65, y: top + 2 * step + 0.05, w: 2.5, h: 0.3, fontSize: 15, bold: true, color: C.background1 });
    text(slide, 'Roslyn\'e dokunan tek proje', { x: 6.65, y: top + 2 * step + 0.36, w: 2.5, h: 0.28, fontSize: 12, color: C.background1 });
    arrow(slide, 5.9, top + step + 0.5, 7.85, top + 2 * step);
    slide.addShape(pres.shapes.CAN, { x: 7.15, y: top + 4 * step - 0.1, w: 1.45, h: 0.88, fill: { color: C.text2 }, line: { color: C.text2, width: 0 }, objectName: 'Veritabanı' });
    text(slide, 'PostgreSQL', { x: 7.15, y: top + 4 * step + 0.22, w: 1.45, h: 0.4, fontSize: 13, bold: true, color: C.background1, align: 'center' });
    arrow(slide, 5.9, top + 4 * step + 0.34, 7.15, top + 4 * step + 0.34);
    card(slide, 0.6, top + 5 * step, 8.65, 0.68, C.text1);
    text(slide, 'RefactorIQ.Common', { x: 0.8, y: top + 5 * step + 0.05, w: 8.2, h: 0.3, fontSize: 15, bold: true, color: C.background1 });
    text(slide, 'Varlıklar, DTO\'lar, hata türleri ve dilden bağımsız analiz sözleşmeleri; hiçbir pakete bağlı değil', { x: 0.8, y: top + 5 * step + 0.36, w: 8.2, h: 0.28, fontSize: 12, color: C.background2 });

    const facts = [
      [fa.FaArrowDownLong, 'Bağımlılık tek yönlü', 'Üst katman alttakini bilir; tersi derlenmez.'],
      [fa.FaCubes, 'Roslyn tek projede', 'İş katmanı yalnız ILanguageProvider sözleşmesini görür.'],
      [fa.FaShieldHalved, 'Kural testle korunur', `${tests.architecture} mimari testi var; katman kuralı derlenmiş assembly'lerde denetlenir.`],
    ];
    for (let i = 0; i < facts.length; i++) {
      const y = 1.6 + i * 1.72;
      await badge(slide, facts[i][0], 9.75, y, 0.62, C.text1);
      text(slide, facts[i][1], { x: 10.55, y: y - 0.02, w: 2.2, h: 0.62, fontSize: 16, bold: true, valign: 'middle' });
      text(slide, facts[i][2], { x: 9.75, y: y + 0.72, w: 3.0, h: 0.85, fontSize: 13, color: C.text2 });
    }
    slide.addNotes('Mimari N katmanlı. Yukarıdan aşağı: arayüz, Web API, iş katmanı, veri erişim katmanı ve veri katmanı. Kural basit: her katman yalnızca bir altındakini bilir. Controller iş servisinin arayüzünü çağırır, servis repository arayüzünü çağırır, repository DbContext\'i kullanır. Controller\'da DbContext ya da repository yoktur. Common en altta: varlıklar ve DTO\'lar orada, hiçbir pakete bağlı değil. Sağdaki yeşil kutu ayrı bir karar: Roslyn\'e dokunan her şey tek bir projede. İş katmanı Roslyn\'i hiç görmüyor, yalnızca ILanguageProvider sözleşmesini görüyor; yarın başka bir dil eklemek yeni bir proje ve tek bir kayıt satırı demek. Bu kurallar kâğıtta kalmıyor: mimari testleri derlenmiş assembly\'lerin referanslarına bakıyor. Açılacak dosyalar: Solution Explorer\'da proje listesi, sonra RefactorIQ.Tests/Architecture/LayerDependencyTests.cs.');
  }

  // ================================================================== 6. Database
  {
    const slide = add('LIGHT', 'Mimari ve tasarım', 'PostgreSQL veritabanı tasarımı');
    const tables = [
      ['Users', 0.6, 1.65, ['Id  PK', 'UserName, Email', 'PasswordHash', 'Role, IsActive']],
      ['Analyses', 3.2, 1.65, ['Id  PK', 'UserId  FK', 'OriginalCode', 'RefactoredCode', 'xmin (satır sürümü)']],
      ['CodeSmells', 5.8, 1.65, ['Id  PK', 'AnalysisId  FK', 'RuleId, Severity', 'SpanStart, SpanLength', 'IsAutoFixable']],
      ['AuditLogs', 0.6, 4.55, ['Id  PK', 'UserId  FK (boş olabilir)', 'Action, Success', 'CreatedAtUtc']],
      ['RefactoringSuggestions', 5.8, 4.55, ['Id  PK', 'CodeSmellId  FK', 'Kind, AppliedStatus', 'ValidationStatus']],
    ];
    for (const [title, x, y, columns] of tables) {
      const height = 0.42 + columns.length * 0.3 + 0.12;
      card(slide, x, y, 2.3, height);
      slide.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w: 2.3, h: 0.42, rectRadius: 0.08, fill: { color: C.text1 }, line: { color: C.text1, width: 0 }, objectName: name('Tablo başlığı') });
      text(slide, title, { x: x + 0.12, y, w: 2.1, h: 0.42, fontSize: 13, bold: true, color: C.background1, valign: 'middle' });
      text(slide, columns.join('\n'), { x: x + 0.12, y: y + 0.5, w: 2.1, h: columns.length * 0.3, fontSize: 12, color: C.text2 });
    }
    const relation = (x1, y1, x2, y2, label, lx, ly) => {
      arrow(slide, x1, y1, x2, y2);
      text(slide, label, { x: lx, y: ly, w: 1.1, h: 0.26, fontSize: 11, color: C.accent5, align: 'center' });
    };
    arrow(slide, 2.9, 2.3, 3.2, 2.3);
    arrow(slide, 5.5, 2.3, 5.8, 2.3);
    relation(1.75, 3.39, 1.75, 4.55, '1 → N', 1.8, 3.84);
    relation(6.95, 3.69, 6.95, 4.55, '1 → N', 7.0, 3.99);
    text(slide, 'Oklar bire-çok (1 → N) ilişkiyi gösterir. Silme: Users → Analyses kısıtlı (Restrict); Analyses → CodeSmells → RefactoringSuggestions zincirleme (Cascade); AuditLogs.UserId boşaltılır (SetNull).', { x: 3.2, y: 4.6, w: 2.35, h: 1.9, fontSize: 11, color: C.accent5 });
    const facts = [
      [fa.FaTableList, '5 tablo', 'Users, Analyses, CodeSmells, RefactoringSuggestions, AuditLogs'],
      [fa.FaCodeBranch, 'Code First', 'Şema yalnız EF Core migration ile değişir.'],
      [fa.FaUserLock, 'Üç rol, en az yetki', 'migrator şemayı kurar; app yalnız veri okur-yazar; test ayrı veritabanında.'],
      [fa.FaCodeCompare, 'İyimser eşzamanlılık', 'xmin satır sürümü; bayat yazma HTTP 409 döner.'],
    ];
    for (let i = 0; i < facts.length; i++) {
      const y = 1.65 + i * 1.3;
      await badge(slide, facts[i][0], 8.6, y, 0.62, C.accent1);
      text(slide, facts[i][1], { x: 9.4, y: y - 0.04, w: 3.33, h: 0.36, fontSize: 17, bold: true });
      text(slide, facts[i][2], { x: 9.4, y: y + 0.34, w: 3.33, h: 0.85, fontSize: 13, color: C.text2 });
    }
    slide.addNotes('Veritabanında beş tablo var. Bir kullanıcının birçok analizi, bir analizin birçok bulgusu, bir bulgunun da refactoring önerisi olur; AuditLogs denetim kayıtlarını tutar. Şemayı elle yazmadım: varlık sınıfları Common içinde, eşleme kuralları Data/Configurations altında Fluent API ile tanımlı ve tablo InitialCreate migration\'ından üretildi. Güvenlik tarafında üç PostgreSQL rolü var: migrator yalnızca şemayı kurar, uygulama çalışırken kullandığı app rolü tablo oluşturamaz, yalnızca veri okur ve yazar. Son olarak eşzamanlılık: Analyses satırında PostgreSQL\'in xmin sütunu satır sürümü olarak kullanılıyor; iki sekmeden aynı analize yazılırsa ikincisi 409 alıyor. Açılacak dosyalar: RefactorIQ.Data/RefactorDbContext.cs, RefactorIQ.Data/Configurations/AnalysisConfiguration.cs ve pgAdmin\'de tablolar.');
  }

  // ================================================================== 7. Repository and DI
  {
    const slide = add('LIGHT', 'Mimari ve tasarım', 'Repository ve Dependency Injection');
    text(slide, 'IGenericRepository<TEntity>: yedi metot', { x: 0.6, y: 1.55, w: 5.9, h: 0.35, fontSize: 16, bold: true });
    code(slide, [
      'GetByIdAsync(id, ct)',
      'ListAsync(predicate, ct)',
      'AnyAsync(predicate, ct)',
      'CountAsync(predicate, ct)',
      'Add(entity)',
      'Update(entity)',
      'Remove(entity)',
    ], 0.6, 1.98, 5.9, 2.35, 16);
    text(slide, 'Kayıt: DataAccess ve Business', { x: 6.83, y: 1.55, w: 5.9, h: 0.35, fontSize: 16, bold: true });
    code(slide, [
      'services.AddScoped(',
      '    typeof(IGenericRepository<>),',
      '    typeof(GenericRepository<>));',
      'services.AddScoped<IUnitOfWork, UnitOfWork>();',
      'services.AddScoped<ICodeAnalysisService,',
      '    CodeAnalysisService>();',
      'services.AddSingleton<ILanguageRegistry,',
      '    LanguageRegistry>();',
    ], 6.83, 1.98, 5.9, 2.35, 13);
    const notes = [
      [fa.FaLayerGroup, 'Scoped', 'DbContext, repository\'ler, UnitOfWork ve servisler: istek başına bir örnek.'],
      [fa.FaCubes, 'Singleton', 'Durumsuz dedektörler, kurallar, dil sağlayıcı ve kayıt defteri.'],
      [fa.FaFloppyDisk, 'Tek işlem', 'Repository SaveChanges çağırmaz; bir iş = bir IUnitOfWork.SaveChangesAsync.'],
    ];
    for (let i = 0; i < notes.length; i++) {
      const x = 0.6 + i * 4.11;
      card(slide, x, 4.65, 3.91, 1.95);
      await badge(slide, notes[i][0], x + 0.25, 4.88, 0.6, C.accent1);
      text(slide, notes[i][1], { x: x + 1.05, y: 4.88, w: 2.7, h: 0.6, fontSize: 18, bold: true, valign: 'middle' });
      text(slide, notes[i][2], { x: x + 0.25, y: 5.62, w: 3.45, h: 0.9, fontSize: 14, color: C.text2 });
    }
    slide.addNotes('Veri erişimi Repository deseniyle yapılıyor ve hocamızın örnek projesindeki Interfaces ve Concrete klasör düzenini izliyor. Generic repository bilinçli olarak küçük: yedi metot. DeleteAll gibi tehlikeli bir metot yok. Tabloya özel sorgular IAnalysisRepository gibi özel arayüzlerde. Sağda kayıt satırları var: açık generic AddScoped satırı, herhangi bir varlık için IGenericRepository istendiğinde GenericRepository verilmesini sağlıyor. Ömürler: veritabanına dokunan her şey Scoped, yani HTTP isteği başına bir örnek; durum tutmayan dedektörler ve kurallar Singleton. Önemli bir kural daha: repository SaveChanges çağırmaz. Bir iş operasyonu tek bir IUnitOfWork.SaveChangesAsync çağrısıyla, yani tek transaction ile biter. Açılacak dosyalar: RefactorIQ.DataAccess/Interfaces/IGenericRepository.cs, RefactorIQ.DataAccess/DataAccessServiceCollectionExtensions.cs ve RefactorIQ.WebApi/Program.cs.');
  }

  // ================================================================== 8. SOLID
  {
    const slide = add('LIGHT', 'Mimari ve tasarım', 'SOLID: koddaki karşılığı');
    const cards = [
      ['S', 'Tek sorumluluk', 'Her kod kokusu ayrı bir dedektör sınıfı; controller yalnız HTTP çevirir.', 'Detectors/\nMagicNumberDetector.cs'],
      ['O', 'Açık / kapalı', 'Yeni kural = yeni sınıf + tek kayıt satırı. Kural kimliği üzerinde switch yok.', 'Analysis/\nCSharpCodeAnalyzer.cs'],
      ['L', 'Yerine geçme', 'FakeLanguageProvider testte C# sağlayıcısının yerine uçtan uca takılır.', 'Tests/Architecture/\nExtensibilityTests.cs'],
      ['I', 'Arayüz ayrımı', 'ICodeAnalyzer, ICodeRefactorer, ICodeValidator ayrı; repository yedi metot.', 'Common/Analysis/\nContracts.cs'],
      ['D', 'Bağımlılığı tersine çevirme', 'ITokenService iş katmanında tanımlı, JwtTokenService WebApi\'de.', 'Business/Interfaces/\nITokenService.cs'],
    ];
    for (let i = 0; i < cards.length; i++) {
      const x = 0.6 + i * 2.45;
      card(slide, x, 1.65, 2.33, 4.95);
      slide.addShape(pres.shapes.OVAL, { x: x + 0.2, y: 1.9, w: 0.9, h: 0.9, fill: { color: C.accent1 }, line: { color: C.accent1, width: 0 }, objectName: name('Harf') });
      text(slide, cards[i][0], { x: x + 0.2, y: 1.9, w: 0.9, h: 0.9, fontSize: 30, bold: true, color: C.background1, align: 'center', valign: 'middle', fontFace: THEME.headFontFace });
      text(slide, cards[i][1], { x: x + 0.2, y: 3.0, w: 1.95, h: 0.75, fontSize: 17, bold: true });
      text(slide, cards[i][2], { x: x + 0.2, y: 3.8, w: 1.95, h: 1.75, fontSize: 14, color: C.text2 });
      text(slide, cards[i][3], { x: x + 0.2, y: 5.75, w: 2.05, h: 0.6, fontFace: MONO, fontSize: 10, color: C.accent1 });
    }
    slide.addNotes('SOLID\'i tanımdan değil koddan göstermek istiyorum. S, tek sorumluluk: her kod kokusunun kendi dedektör sınıfı var; controller yalnızca HTTP isteğini servise çeviriyor. O, açık-kapalı: analizci dedektörleri IEnumerable olarak alıyor; yeni bir kural eklemek için yeni bir sınıf yazıp bir kayıt satırı ekliyorum, mevcut kodda switch ya da if zinciri değişmiyor. Bunu kanıtlayan bir test de var. L, yerine geçme: testlerde sahte bir dil sağlayıcısı gerçek C# sağlayıcısının yerine takılıyor ve sistem değişmeden çalışıyor. I, arayüz ayrımı: analiz, düzeltme ve doğrulama üç ayrı küçük arayüz. D, bağımlılığın tersine çevrilmesi: iş katmanı token üretmeyi bir arayüz olarak tanımlıyor, JWT ayrıntısı WebApi\'de kalıyor. Açılacak dosyalar: slayttaki beş dosya; ayrıntı Documentation/06_SOLID.md içinde.');
  }

  // ================================================================== 9. Roslyn engine
  pres.addSection({ title: 'Analiz ve refactoring' });
  {
    const slide = add('LIGHT', 'Analiz ve refactoring', 'Roslyn analiz motoru');
    const steps = [
      ['Kaynak kod', 'Güvenilmeyen girdi'],
      ['Sınırlar', 'Boyut, iç içelik, süre'],
      ['Syntax Tree', 'Tek ayrıştırma'],
      ['Semantic Model', 'Tipler ve semboller'],
      ['7 dedektör', 'Strategy deseni'],
      ['Sıralı bulgular', 'Konuma göre, hep aynı'],
    ];
    const width = 1.78;
    for (let i = 0; i < steps.length; i++) {
      const x = 0.6 + i * (width + 0.29);
      card(slide, x, 1.8, width, 1.25, i === steps.length - 1 ? C.accent3 : i === 0 ? C.text2 : C.accent1);
      text(slide, steps[i][0], { x: x + 0.1, y: 1.96, w: width - 0.2, h: 0.4, fontSize: 16, bold: true, color: C.background1, align: 'center' });
      text(slide, steps[i][1], { x: x + 0.1, y: 2.4, w: width - 0.2, h: 0.5, fontSize: 12, color: C.background1, align: 'center' });
      if (i < steps.length - 1) arrow(slide, x + width, 2.425, x + width + 0.29, 2.425);
    }
    card(slide, 0.6, 3.55, 5.9, 2.85);
    await badge(slide, fa.FaBan, 0.85, 3.8, 0.6, C.accent4);
    text(slide, 'Neden Regex değil?', { x: 1.65, y: 3.8, w: 4.6, h: 0.6, fontSize: 19, bold: true, valign: 'middle' });
    bullets(slide, [
      'Yorum ya da string içindeki "== true" kod değildir.',
      'Metin, tipi bilmez: bool ile bool? ayırt edilemez.',
      'Roslyn ağacı ve semantik model ikisini de bilir.',
    ], { x: 0.85, y: 4.65, w: 5.4, h: 1.6, fontSize: 16, color: C.text2 });
    card(slide, 6.83, 3.55, 5.9, 2.85);
    await badge(slide, fa.FaShieldHalved, 7.08, 3.8, 0.6, C.accent3);
    text(slide, 'Kullanıcı kodu asla çalıştırılmaz', { x: 7.88, y: 3.8, w: 4.6, h: 0.6, fontSize: 19, bold: true, valign: 'middle' });
    bullets(slide, [
      'Emit yok; yalnız derleyici tanıları kullanılır.',
      'Sözdizimi hatası varsa tespit yapılmaz.',
      'Derleme hatası varsa tespit var, otomatik düzeltme kapalı.',
    ], { x: 7.08, y: 4.65, w: 5.4, h: 1.6, fontSize: 16, color: C.text2 });
    slide.addNotes('Analizin akışı soldan sağa. Gelen kod güvenilmeyen girdi: önce boyut, iç içelik ve süre sınırlarından geçiyor. Sonra Roslyn kodu bir kez ayrıştırıp sözdizimi ağacını, ardından derleme ve semantik modeli kuruyor. Sözdizimi ağacı kodun yapısını, semantik model ise tipleri ve sembolleri veriyor. On iki dedektör aynı arayüzü uygulayan ayrı sınıflar; bu Strategy deseni. Bulgular konuma göre sıralanıyor, bu yüzden sonuç her çalıştırmada aynı. Regex kullanmadım, çünkü metin tipi bilmez: "x == true" ifadesinde x bir "bool?" ise sadeleştirmek kodu bozar ve bunu ancak semantik model söyleyebilir. Son olarak güvenlik: kullanıcının kodu hiçbir koşulda çalıştırılmıyor, yalnızca derleyicinin tanıları okunuyor. Açılacak dosyalar: RefactorIQ.Languages.CSharp/Analysis/CSharpCodeAnalyzer.cs ve Detectors/DeepNestingDetector.cs.');
  }

  // ================================================================== 10. Safe refactoring
  {
    const slide = add('LIGHT', 'Analiz ve refactoring', 'Güvenli refactoring');
    const loop = [
      ['1', 'Ön koşulu denetle', 'Taze semantik modelle: tip tam olarak bool mu?'],
      ['2', 'Yalnız o düğümü yeniden yaz', 'Boşluklar ve satır sonları aynen korunur.'],
      ['3', 'Doğrula', 'Sözdizimi, yapı, anlamsal karşılaştırma, yeni derleme hatası yok.'],
      ['4', 'Olmadıysa geri al', 'O adım iptal edilir, gerekçesi kaydedilir.'],
    ];
    for (let i = 0; i < loop.length; i++) {
      const y = 1.65 + i * 0.98;
      slide.addShape(pres.shapes.OVAL, { x: 0.6, y, w: 0.66, h: 0.66, fill: { color: C.accent1 }, line: { color: C.accent1, width: 0 }, objectName: name('Adım') });
      text(slide, loop[i][0], { x: 0.6, y, w: 0.66, h: 0.66, fontSize: 20, bold: true, color: C.background1, align: 'center', valign: 'middle' });
      text(slide, loop[i][1], { x: 1.5, y: y - 0.03, w: 5.0, h: 0.36, fontSize: 18, bold: true });
      text(slide, loop[i][2], { x: 1.5, y: y + 0.35, w: 5.0, h: 0.4, fontSize: 14, color: C.text2 });
    }
    card(slide, 6.83, 1.65, 5.9, 3.75);
    text(slide, 'Bulunur ama düzeltilmez', { x: 7.08, y: 1.85, w: 5.4, h: 0.4, fontSize: 18, bold: true });
    const refused = ['bool? (nullable)', 'dynamic', 'kullanıcı tanımlı operatör', 'örtük dönüşüm', 'expression tree', 'içinde yorum olan ifade', '#if direktifi', 'CallerArgumentExpression'];
    for (let i = 0; i < refused.length; i++) {
      const x = 7.08 + (i % 2) * 2.74;
      const y = 2.42 + Math.floor(i / 2) * 0.7;
      slide.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w: 2.62, h: 0.52, rectRadius: 0.1, fill: { color: C.background1 }, line: { color: C.accent2, width: 1 }, objectName: name('Durum') });
      text(slide, refused[i], { x, y, w: 2.62, h: 0.52, fontSize: 13, align: 'center', valign: 'middle' });
    }
    card(slide, 0.6, 5.7, 12.13, 0.95, C.text1);
    text(slide, [
      { text: 'İddiamız: ', options: { bold: true, color: C.accent6 } },
      { text: 'ön koşulu denetlenmiş, anlamsal olarak karşılaştırılmış ve derleyiciyle doğrulanmış. Davranış eşdeğerliği kanıtlandı demiyoruz.', options: { color: C.background1 } },
    ], { x: 0.9, y: 5.7, w: 11.53, h: 0.95, fontSize: 16, valign: 'middle' });
    slide.addNotes('Projenin en özenli kısmı burası. Motor her düzeltmeyi tek tek ve dört adımda uyguluyor. Önce ön koşulları taze bir semantik modelle yeniden denetliyor; örneğin karşılaştırılan ifadenin tipi tam olarak bool mu. Sonra yalnızca o düğümü yeniden yazıyor; biçimlendirici kullanmıyor, boşluklar ve satır sonları aynen kalıyor. Üçüncü adım doğrulama: sözdizimi, yapısal gidiş-dönüş, öncesi ve sonrası anlamsal karşılaştırma ve yeni derleme hatası olmaması. Herhangi biri başarısızsa yalnızca o adım geri alınıyor ve gerekçesi kullanıcıya gösteriliyor. Sağdaki durumlarda araç bulguyu raporluyor ama düzeltmiyor; çünkü güvenliğini doğrulayamıyor. Alttaki cümle önemli: derlemenin başarılı olması davranışın aynı kaldığının kanıtı değildir, bu yüzden böyle bir iddiada bulunmuyoruz. Açılacak dosyalar: RefactorIQ.Languages.CSharp/Refactoring/CSharpRefactoringEngine.cs, RedundantBooleanComparisonRule.cs içindeki Evaluate metodu ve Safety/SemanticSafetyVerifier.cs.');
  }

  // ================================================================== 11. Before / after
  {
    const slide = add('LIGHT', 'Analiz ve refactoring', 'Önce ve sonra: tekrarlanabilir sonuç');
    picture(slide, path.join(shots, '05-preview-diff-en.png'), 0.6, 1.6, 7.9, 4.95, 'Uygulamanın önizleme ekranı: solda özgün kod, sağda düzeltilmiş kod');
    const facts = [
      [fa.FaEquals, 'Deterministik', 'Aynı girdi, aynı bulgular, aynı sıra. Saat, rastgelelik ya da GUID yok.'],
      [fa.FaRepeat, 'İdempotent', 'R(R(x)) = R(x). İkinci "Apply" hiçbir şeyi değiştirmez.'],
      [fa.FaRotateLeft, 'Geri alınabilir', 'Özgün kod değişmeden saklanır; sonuç her zaman ondan yeniden hesaplanır.'],
    ];
    for (let i = 0; i < facts.length; i++) {
      const y = 1.7 + i * 1.65;
      await badge(slide, facts[i][0], 8.9, y, 0.66, C.accent1);
      text(slide, facts[i][1], { x: 9.75, y, w: 2.98, h: 0.66, fontSize: 19, bold: true, valign: 'middle' });
      text(slide, facts[i][2], { x: 8.9, y: y + 0.78, w: 3.83, h: 0.8, fontSize: 14, color: C.text2 });
    }
    slide.addNotes('Bu, uygulamanın gerçek önizleme ekranı. Solda özgün kod, sağda düzeltmelerden sonraki hâli. Sekiz satırlık if-else tek satıra inmiş, çift olumsuzlama kalkmış. Önizleme hiçbir şey kaydetmiyor; yalnızca "Apply" dediğimde yazılıyor. Üç özellik: deterministik, yani aynı kodu yüz kere analiz etsem aynı bulguları aynı sırada alırım; motorun içinde saat, rastgelelik ya da sırasız koleksiyon yok. İdempotent: düzeltmeyi ikinci kez uygularsam hiçbir şey değişmez, demoda bunu göstereceğim. Geri alınabilir: özgün kod veritabanında değişmeden duruyor ve sunucu sonucu her zaman ondan yeniden hesaplıyor, istemciden gelen koda güvenmiyor. Açılacak dosyalar: RefactorIQ.Business/Services/RefactoringService.cs ve RefactorIQ.Tests/Unit/Engine/DeterminismTests.cs.');
  }

  // ================================================================== 12. Security
  pres.addSection({ title: 'Güvenlik ve kanıt' });
  {
    const slide = add('LIGHT', 'Güvenlik ve kanıt', 'Kimlik doğrulama, yetkilendirme, denetim kaydı');
    const rows = [
      [fa.FaKey, 'Kimlik doğrulama', 'Parola PasswordHasher ile tuzlu özet olarak saklanır. JWT 60 dakika geçerli; issuer, audience, süre ve imza doğrulanır.'],
      [fa.FaUserShield, 'Yetkilendirme', 'Roller: User ve Admin. Her uç varsayılan olarak giriş ister. Başkasının analizi 404 döner ve kaydedilir.'],
      [fa.FaClipboardList, 'Denetim kaydı', 'Giriş, analiz, düzeltme ve yetkisiz erişim AuditLogs tablosuna yazılır. Parola, token ve kaynak kod loglanmaz.'],
    ];
    for (let i = 0; i < rows.length; i++) {
      const y = 1.7 + i * 1.65;
      await badge(slide, rows[i][0], 0.6, y, 0.72, C.accent1);
      text(slide, rows[i][1], { x: 1.55, y: y - 0.02, w: 4.6, h: 0.4, fontSize: 19, bold: true });
      text(slide, rows[i][2], { x: 1.55, y: y + 0.42, w: 4.6, h: 1.1, fontSize: 14, color: C.text2 });
    }
    const placed = picture(slide, path.join(shots, '16-admin-logs-en.png'), 6.5, 1.65, 6.23, 4.3, 'Yönetici ekranındaki denetim kayıtları');
    text(slide, 'Yönetici ekranı: denetim kayıtları', { x: placed.x, y: placed.y + placed.h + 0.12, w: placed.w, h: 0.3, fontSize: 12, color: C.accent5 });
    slide.addNotes('Güvenliği üç soruya böldüm: kimsin, iznin var mı, bu kayıt senin mi. Kimlik: parolalar düz metin saklanmıyor, çerçevenin PasswordHasher sınıfıyla tuzlu özet olarak saklanıyor. Girişte bir JWT üretiliyor ve her istekte imzası, süresi, issuer ve audience değeri doğrulanıyor. Yetki: iki rol var. Varsayılan politika kapalı; yani bir uç özellikle AllowAnonymous denmediyse giriş ister. Sahiplik denetimi iş katmanında: başka bir kullanıcının analiz numarasını yazarsam 404 alırım ve bu deneme denetim kaydına düşer. Sağdaki ekran yönetici panelindeki gerçek kayıtlar. Dürüst bir sınır: çıkış yapmak istemcide token\'ı silmektir; sunucu tarafında iptal listesi yok. Açılacak dosyalar: RefactorIQ.Business/Services/AuthService.cs, RefactorIQ.Business/Services/OwnedAnalysisReader.cs ve RefactorIQ.WebApi/Program.cs içindeki yetkilendirme bölümü.');
  }

  // ================================================================== 13. Screens
  {
    const slide = add('LIGHT', 'Güvenlik ve kanıt', 'Uygulamadan gerçek ekranlar');
    const left = picture(slide, path.join(shots, '04-analyzer-findings-en.png'), 0.6, 1.6, 5.92, 3.9, 'Analiz ekranı: editörde işaretlenen satırlar ve bulgu listesi');
    text(slide, 'Bulgular satır konumlarıyla listelenir', { x: left.x, y: left.y + left.h + 0.15, w: left.w, h: 0.35, fontSize: 15, bold: true });
    text(slide, 'Editördeki işaretler ve sağdaki liste aynı analiz kaydından gelir.', { x: left.x, y: left.y + left.h + 0.52, w: left.w, h: 0.5, fontSize: 13, color: C.text2 });
    const right = picture(slide, path.join(shots, '08-unsafe-fixes-refused-en.png'), 6.81, 1.6, 5.92, 3.9, 'Güvenli olmayan düzeltmelerin gerekçeleriyle reddedildiği ekran');
    text(slide, 'Güvenli olmayan düzeltme reddedilir', { x: right.x, y: right.y + right.h + 0.15, w: right.w, h: 0.35, fontSize: 15, bold: true });
    text(slide, 'Araç neden düzeltmediğini gerekçe koduyla açıklar.', { x: right.x, y: right.y + right.h + 0.52, w: right.w, h: 0.5, fontSize: 13, color: C.text2 });
    slide.addNotes('İki gerçek ekran görüntüsü. Soldaki analiz ekranı: editörde sorunlu satırlar işaretli, sağda bulgu listesi var; her bulgunun kural kodu, önem derecesi, satır ve sütunu ve otomatik düzeltilebilir olup olmadığı yazıyor. Sağdaki ekran projenin karakterini gösteriyor: UnsafeRefactoringExample dosyasında araç kokuları buluyor ama düzeltmiyor ve nedenini söylüyor; örneğin operand nullable olduğu için. Bütün ekran görüntüleri Playwright ile otomatik alındı, elle düzenlenmedi. Bunları birazdan canlı göstereceğim. Açılacak dosya yok; canlı demoya hazırlık.');
  }

  // ================================================================== 14. Tests
  {
    const slide = add('LIGHT', 'Güvenlik ve kanıt', 'Gerçek test sonuçları');
    const tiles = [
      [String(tests.unit), 'Birim testi', 'Dedektörler, kurallar, güvenlik matrisi, motor, determinizm'],
      [String(tests.integration), 'Bütünleşik test', 'Gerçek PostgreSQL üzerinde: şema, repository, API, sahiplik, 409'],
      [String(tests.architecture), 'Mimari testi', 'Katman bağımlılıkları, kaynak kuralları, genişleyebilirlik'],
      [String(tests.e2e), 'Uçtan uca test', 'Playwright ile tarayıcıda gerçek kullanım senaryoları'],
    ];
    for (let i = 0; i < tiles.length; i++) {
      const x = 0.6 + i * 3.08;
      card(slide, x, 1.65, 2.88, 3.05);
      text(slide, tiles[i][0], { x: x + 0.2, y: 1.8, w: 2.48, h: 1.15, fontSize: 64, bold: true, color: C.accent1, align: 'center', valign: 'middle', fontFace: THEME.headFontFace });
      text(slide, tiles[i][1], { x: x + 0.2, y: 3.0, w: 2.48, h: 0.4, fontSize: 18, bold: true, align: 'center' });
      text(slide, tiles[i][2], { x: x + 0.2, y: 3.48, w: 2.48, h: 1.2, fontSize: 13, color: C.text2, align: 'center' });
    }
    card(slide, 0.6, 5.0, 12.13, 1.45, C.text1);
    text(slide, `${tests.total} test · 0 başarısız · 0 atlanan`, { x: 0.9, y: 5.13, w: 6.2, h: 0.6, fontSize: 26, bold: true, color: C.background1, valign: 'middle', fontFace: THEME.headFontFace });
    text(slide, 'Derleme 0 uyarı · arayüz lint ve build · gizli bilgi taraması: bulgu yok', { x: 0.9, y: 5.77, w: 6.9, h: 0.5, fontSize: 14, color: C.background2 });
    text(slide, `Evidence/${evidenceName}/summary.txt\nTek komut: Scripts\\Test.ps1`, { x: 7.95, y: 5.2, w: 4.6, h: 1.05, fontFace: MONO, fontSize: 11, color: C.accent6, valign: 'middle' });
    slide.addNotes(`Bu sayılar elle yazılmadı; Scripts\\Test.ps1 betiğinin son tam çalıştırmasından, Evidence klasöründeki summary.txt dosyasından alındı. ${tests.unit} birim testi dedektörleri, üç düzeltme kuralının güvenlik matrisini, motoru ve determinizmi sınıyor. ${tests.integration} bütünleşik test gerçek bir PostgreSQL test veritabanında çalışıyor; bellek içi sahte veritabanı kullanmadım. ${tests.architecture} mimari testi katman kurallarını denetliyor. ${tests.e2e} uçtan uca test Playwright ile gerçek tarayıcıda kayıt, giriş, analiz, önizleme, uygulama, geri alma ve yetki senaryolarını yürütüyor. Toplam ${tests.total} test, hepsi geçiyor. İsterseniz betiği şimdi çalıştırabilirim; birkaç dakika sürer. Açılacak dosyalar: Evidence klasöründeki summary.txt ve Documentation/13_TEST_REPORT.md.`);
  }

  // ================================================================== 15. Live demo
  pres.addSection({ title: 'Demo ve kapanış' });
  {
    const slide = add('DARK', 'Demo ve kapanış', 'Canlı demo');
    const steps = [
      ['Başlat', 'Start.cmd ile tek komut; tarayıcıda giriş'],
      ['Analiz et', 'CombinedSmellsExample.cs yükle, Analyze'],
      ['Önizle ve uygula', 'Diff ve doğrulama sonuçları, sonra Apply'],
      ['Tekrarla ve geri al', 'İkinci Apply: değişiklik yok; Undo'],
      ['Reddedilenler', 'UnsafeRefactoringExample.cs ve gerekçeler'],
      ['Arka plan', 'Yönetici logları, Swagger, pgAdmin, kod ve testler'],
    ];
    for (let i = 0; i < steps.length; i++) {
      const x = 0.6 + (i % 3) * 4.11;
      const y = 1.75 + Math.floor(i / 3) * 2.45;
      card(slide, x, y, 3.91, 2.15, C.text2);
      slide.addShape(pres.shapes.OVAL, { x: x + 0.3, y: y + 0.3, w: 0.7, h: 0.7, fill: { color: C.accent1 }, line: { color: C.accent1, width: 0 }, objectName: name('Demo adımı') });
      text(slide, String(i + 1), { x: x + 0.3, y: y + 0.3, w: 0.7, h: 0.7, fontSize: 22, bold: true, color: C.background1, align: 'center', valign: 'middle' });
      text(slide, steps[i][0], { x: x + 1.2, y: y + 0.3, w: 2.5, h: 0.7, fontSize: 19, bold: true, color: C.background1, valign: 'middle' });
      text(slide, steps[i][1], { x: x + 0.3, y: y + 1.2, w: 3.35, h: 0.8, fontSize: 14, color: C.background2 });
    }
    slide.addNotes('Şimdi uygulamayı canlı gösteriyorum. Sıra şöyle: Start.cmd ile tek komutla başlatıyorum ve demo kullanıcısıyla giriş yapıyorum. Samples klasöründen CombinedSmellsExample.cs dosyasını yükleyip Analyze diyorum; bulguları ve satırlarını gösteriyorum. Preview ile farkı ve doğrulama sonuçlarını gösterip Apply diyorum. Aynı işlemi ikinci kez yapıp hiçbir şeyin değişmediğini, sonra Undo ile geri aldığımı gösteriyorum. UnsafeRefactoringExample.cs ile aracın düzeltmeyi reddettiği durumları ve gerekçelerini gösteriyorum. Son olarak yönetici hesabıyla denetim kayıtlarını, Swagger\'ı, pgAdmin\'de tabloları, ardından kodu ve test sonuçlarını açıyorum. Adım adım metin ve bir şey ters giderse yapılacaklar Documentation/12_DEMO_SCRIPT.md dosyasında. Demo hesaplarının parolaları için: Scripts\\Setup.ps1 -ShowDemoAccounts.');
  }

  // ================================================================== 16. Limits and future
  {
    const slide = add('LIGHT', 'Demo ve kapanış', 'Sınırlar ve gelecek çalışmalar');
    card(slide, 0.6, 1.65, 5.9, 4.3);
    await badge(slide, fa.FaTriangleExclamation, 0.85, 1.9, 0.62, C.accent2);
    text(slide, 'Bugünkü sınırlar', { x: 1.67, y: 1.9, w: 4.5, h: 0.62, fontSize: 20, bold: true, valign: 'middle' });
    bullets(slide, [
      'Tek dosya ve yalnız C#; çözüm (solution) analizi yok.',
      'Otomatik düzeltme sekiz kuralda; RF004–RF007 yalnız tespit.',
      'Davranış eşdeğerliği kanıtlanmaz; denetlenir ve doğrulanır.',
      'JWT sunucu tarafında iptal edilemez; ömrü 60 dakika.',
      'İptal edilemeyen derleyici işi analiz yuvasını bir süre meşgul edebilir.',
    ], { x: 0.85, y: 2.75, w: 5.4, h: 3.0, fontSize: 16, color: C.text2 });
    card(slide, 6.83, 1.65, 5.9, 4.3);
    await badge(slide, fa.FaRocket, 7.08, 1.9, 0.62, C.accent3);
    text(slide, 'Gelecekte eklenebilecekler', { x: 7.9, y: 1.9, w: 4.5, h: 0.62, fontSize: 20, bold: true, valign: 'middle' });
    bullets(slide, [
      'Çok dosyalı ve proje düzeyinde analiz.',
      'Yeni kurallar: yeni sınıf ve tek kayıt satırı yeterli.',
      'Yeni dil: ILanguageProvider uygulayan ayrı bir proje.',
      'Yenileme token\'ı ve sunucu tarafı oturum iptali.',
      'Uzun metot gibi kurallar için yönlendirmeli refactoring.',
    ], { x: 7.08, y: 2.75, w: 5.4, h: 3.0, fontSize: 16, color: C.text2 });
    text(slide, 'Tam liste: Documentation/18_KNOWN_LIMITATIONS.md', { x: 0.6, y: 6.2, w: 12.13, h: 0.35, fontSize: 13, italic: true, color: C.text2 });
    slide.addNotes('Sınırları saklamıyorum, çünkü güvenlik iddiası olan bir aracın neyi garanti etmediğini de söylemesi gerekir. Araç tek dosya ve yalnızca C# analiz ediyor. Otomatik düzeltme sekiz kuralda var; uzun metot gibi dört kural yalnızca öneri veriyor ve düzeltmeli kurallar da güvenliğini doğrulayamadıkları bulguya dokunmuyor. Davranış eşdeğerliğini kanıtlamıyoruz; ön koşulları denetleyip derleyiciyle doğruluyoruz. JWT sunucuda iptal edilemiyor, bu yüzden ömrü kısa tutuldu. Bir de teknik sınır var: Roslyn\'in bazı işleri iptal edilemiyor; kötü niyetli bir girdi analiz yuvasını bir süre meşgul edebilir, yerel tek kullanıcılı bir araç için bunu kabul ettik. Sağda gelecek işler var ve hiçbiri yapılmış gibi sunulmuyor. Mimari bunlara hazır: yeni kural ya da yeni dil eklemek mevcut kodu değiştirmeyi gerektirmiyor. Tam liste Documentation/18_KNOWN_LIMITATIONS.md dosyasında.');
  }

  // ================================================================== 17. Conclusion
  {
    const slide = add('DARK', 'Demo ve kapanış', 'Sonuç');
    const points = [
      [fa.FaLayerGroup, 'Katmanlı ve test edilen mimari', 'Bağımlılık kuralları mimari testleriyle korunuyor.'],
      [fa.FaShieldHalved, 'Güvenliği öne alan refactoring', 'Doğrulanamayan düzeltme yapılmıyor; gerekçesi gösteriliyor.'],
      [fa.FaVial, 'Kanıtlanabilir sonuç', `${tests.total} test geçiyor; çıktıları Evidence klasöründe.`],
    ];
    for (let i = 0; i < points.length; i++) {
      const y = 1.8 + i * 1.35;
      await badge(slide, points[i][0], 0.6, y, 0.8, C.accent1);
      text(slide, points[i][1], { x: 1.65, y: y - 0.02, w: 6.2, h: 0.42, fontSize: 21, bold: true, color: C.background1 });
      text(slide, points[i][2], { x: 1.65, y: y + 0.45, w: 6.2, h: 0.5, fontSize: 15, color: C.background2 });
    }
    card(slide, 8.4, 1.8, 4.33, 3.55, C.text2);
    text(slide, 'Teşekkürler', { x: 8.7, y: 2.2, w: 3.73, h: 0.8, fontSize: 36, bold: true, color: C.background1, fontFace: THEME.headFontFace });
    text(slide, 'Sorularınızı kod üzerinden yanıtlamaya hazırım.', { x: 8.7, y: 3.15, w: 3.73, h: 1.0, fontSize: 17, color: C.accent6 });
    text(slide, 'Documentation/11_EXAM_QUESTIONS.md', { x: 8.7, y: 4.5, w: 3.73, h: 0.4, fontFace: MONO, fontSize: 11, color: C.accent6 });
    slide.addNotes('Özetle üç şey söylemek istiyorum. Birincisi, mimari katmanlı ve bu yalnızca klasör adı değil; kuralları testler koruyor. İkincisi, araç güvenliği özelliğin önüne koyuyor: doğrulayamadığı düzeltmeyi yapmıyor ve nedenini söylüyor. Üçüncüsü, sonuç kanıtlanabilir: testlerin hepsi gerçek çalıştırmalardan ve çıktıları depoda duruyor. Teşekkür ederim; sorularınızı kodu açarak yanıtlamak isterim. Sık sorulabilecek sorular ve hangi dosyayı açacağım Documentation/11_EXAM_QUESTIONS.md dosyasında.');
  }

  // ================================================================== Backup slides
  pres.addSection({ title: 'Yedek slaytlar' });
  {
    const slide = add('LIGHT', 'Yedek slaytlar', 'Yedek: güvenlik matrisi');
    const header = (value) => ({ text: value, options: { bold: true, color: HEX.lt1, fill: { color: HEX.dk1 }, fontSize: 12 } });
    const cell = (value) => ({ text: value, options: { fontSize: 11, color: HEX.dk1 } });
    const rows = [
      ['Nullable (bool?)', 'Operandın tipi tam olarak bool değil', 'Raporlanır, düzeltilmez'],
      ['dynamic', 'Tip ya da bağlama dinamik', 'Raporlanır, düzeltilmez'],
      ['Kullanıcı tanımlı operatör', 'Operatör derleyicinin yerleşik operatörü değil', 'Raporlanır, düzeltilmez'],
      ['Örtük dönüşüm', 'İfadenin tipi ile dönüştürülen tip farklı', 'Raporlanır, düzeltilmez'],
      ['Expression tree', 'İfade bir Expression lambda\'sının içinde', 'Raporlanır, düzeltilmez'],
      ['Yorum ya da #if', 'Yeniden yazılacak bölgede yorum ya da direktif var', 'Raporlanır, düzeltilmez'],
      ['CallerArgumentExpression', 'Argümanın kaynak metni gözlemleniyor', 'Raporlanır, düzeltilmez'],
      ['Operatör önceliği', 'Olumsuzlanan ifade gerekiyorsa paranteze alınır', 'Düzeltilir; yapı denetimi geçmezse geri alınır'],
      ['Yan etkiler, overload', 'Öncesi ve sonrası semboller karşılaştırılır', 'Fark varsa adım geri alınır'],
    ];
    slide.addTable([[header('Durum'), header('Denetim'), header('Sonuç')]].concat(rows.map((row) => row.map(cell))), {
      x: 0.6, y: 1.6, w: 12.13, colW: [3.0, 5.4, 3.73], rowH: 0.46, border: { type: 'solid', pt: 0.75, color: 'CBD5E1' }, valign: 'middle', margin: [0.03, 0.1, 0.03, 0.1], objectName: 'Güvenlik matrisi',
    });
    text(slide, 'Her satır RF001, RF002 ve RF003 için ayrı regresyon testiyle korunur: RefactorIQ.Tests/Unit/Rules', { x: 0.6, y: 6.4, w: 12.13, h: 0.35, fontSize: 12, color: C.accent5 });
    slide.addNotes('Yedek slayt: hoca "hangi durumlarda düzeltmiyorsunuz" diye sorarsa. Üstteki yedi durumda araç bulguyu raporlar ama düzeltmez ve bir gerekçe kodu verir; örneğin NullableOperand ya da UserDefinedOperator. Alttaki iki satırda düzeltme yapılır ama sonradan denetlenir: yapı ya da semboller değiştiyse o adım geri alınır. Açılacak dosyalar: RefactorIQ.Languages.CSharp/Refactoring/Safety klasörü ve RefactorIQ.Tests/Unit/Rules/RedundantBooleanComparisonTests.cs.');
  }
  const flow = (slide, steps) => {
    for (let i = 0; i < steps.length; i++) {
      const y = 1.6 + i * 0.76;
      slide.addShape(pres.shapes.OVAL, { x: 0.6, y: y + 0.04, w: 0.52, h: 0.52, fill: { color: C.accent1 }, line: { color: C.accent1, width: 0 }, objectName: name('Akış adımı') });
      text(slide, String(i + 1), { x: 0.6, y: y + 0.04, w: 0.52, h: 0.52, fontSize: 15, bold: true, color: C.background1, align: 'center', valign: 'middle' });
      slide.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 1.35, y: y + 0.07, w: 2.05, h: 0.46, rectRadius: 0.1, fill: { color: C.text1 }, line: { color: C.text1, width: 0 }, objectName: name('Katman') });
      text(slide, steps[i][0], { x: 1.35, y: y + 0.07, w: 2.05, h: 0.46, fontSize: 12, bold: true, color: C.background1, align: 'center', valign: 'middle' });
      text(slide, steps[i][1], { x: 3.65, y: y + 0.02, w: 4.5, h: 0.56, fontFace: MONO, fontSize: 12, color: C.accent1, valign: 'middle' });
      text(slide, steps[i][2], { x: 8.3, y: y + 0.02, w: 4.43, h: 0.56, fontSize: 13, color: C.text2, valign: 'middle' });
    }
  };
  {
    const slide = add('LIGHT', 'Yedek slaytlar', 'Yedek: analiz isteğinin akışı');
    flow(slide, [
      ['Presentation', 'api/http.ts\nPOST /api/analyses', 'İstek JWT ile gider; arayüz yalnız HTTP konuşur.'],
      ['WebApi', 'AnalysesController\nICodeAnalysisService.CreateAsync', 'Controller yalnız çevirir; iş kuralı içermez.'],
      ['Business', 'CodeAnalysisService\nILanguageRegistry.GetRequired', 'Girdi denetlenir, dil sağlayıcısı bulunur.'],
      ['Business', 'IAnalysisRunner.RunAsync', 'Eşzamanlılık yuvası ve süre sınırı uygulanır.'],
      ['Languages.CSharp', 'CSharpCodeAnalyzer.Analyze\nICodeSmellDetector.Detect', 'Tek ayrıştırma, on iki dedektör, sıralı bulgular.'],
      ['DataAccess', 'IAnalysisRepository.Add\nIUnitOfWork.SaveChangesAsync', 'Analiz ve bulguları tek transaction ile yazılır.'],
      ['WebApi', '201 Created\nAnalysisDetailDto', 'Varlık dışarı çıkmaz; DTO döner, denetim kaydı yazılır.'],
    ]);
    slide.addNotes('Yedek slayt: "Analyze butonuna basınca ne oluyor" sorusu için. İstek AnalysesController\'a gelir; controller yalnızca ICodeAnalysisService.CreateAsync çağırır. Servis girdiyi denetler, dil sağlayıcısını kayıt defterinden alır, analizi AnalysisRunner üzerinden süre ve eşzamanlılık sınırıyla çalıştırır, sonucu AnalysisMapper ile varlığa çevirir, repository\'ye ekler ve tek bir SaveChangesAsync ile kaydeder. Sıra diyagramı Documentation/diagrams/05-sequence-analyze.png dosyasında, ayrıntılı anlatım Documentation/10_CODE_WALKTHROUGH.md içinde.');
  }
  {
    const slide = add('LIGHT', 'Yedek slaytlar', 'Yedek: önizleme ve uygulama akışı');
    flow(slide, [
      ['WebApi', 'RefactoringController\nIRefactoringService.PreviewAsync', 'Önizleme hesaplar, kaydetmez; sürüm ve özet döner.'],
      ['Presentation', 'expectedVersion + previewHash', 'Apply isteği gördüğü sürümü ve özeti geri yollar.'],
      ['Business', 'IOwnedAnalysisReader.GetAsync\nOwnedAnalysisReader.EnsureVersion', 'Yabancı kayıt 404; eski sürüm 409.'],
      ['Languages.CSharp', 'CSharpRefactoringEngine.Refactor', 'Sonuç her zaman özgün koddan yeniden hesaplanır.'],
      ['Business', 'refactoring.stale_preview', 'Özet uyuşmuyorsa 409; hiçbir şey yazılmaz.'],
      ['DataAccess', 'IUnitOfWork.SaveChangesAsync', 'Tek transaction; xmin çakışırsa 409 concurrency.conflict.'],
      ['Business', 'IRefactoringService.UndoAsync', 'Son işlem geri alınır; özgün kod hiç değişmez.'],
    ]);
    slide.addNotes('Yedek slayt: refactoring akışı ve eşzamanlılık. Önizleme hesaplar ama kaydetmez; yanıtta sürüm ve önizleme özeti döner. Uygulama isteği bunları geri gönderir; sunucu sonucu özgün koddan yeniden hesaplar, istemcinin gönderdiği koda güvenmez. Sürüm ya da özet uyuşmuyorsa 409 döner ve hiçbir şey yazılmaz. İki sekmeden aynı anda uygularsam biri başarılı olur, diğeri 409 alır. Sıra diyagramı Documentation/diagrams/06-sequence-refactor.png dosyasında. Açılacak dosya: RefactorIQ.Business/Services/RefactoringService.cs.');
  }
  {
    const slide = add('LIGHT', 'Yedek slaytlar', 'Yedek: varlık ilişki diyagramı');
    picture(slide, path.join(diagrams, '04-er-diagram.png'), 0.6, 1.5, 12.13, 5.3, 'Tüm sütunlarıyla varlık ilişki diyagramı');
    slide.addNotes('Yedek slayt: tabloların tüm sütunları sorulursa. Diyagram Fluent API yapılandırmalarından ve InitialCreate migration\'ından çıkarıldı. Birincil ve yabancı anahtarlar işaretli. Enum değerleri metin olarak, zamanlar UTC olarak saklanıyor. Açılacak dosyalar: RefactorIQ.Data/Configurations klasörü ve RefactorIQ.Data/Migrations altındaki InitialCreate dosyası.');
  }
  {
    const slide = add('LIGHT', 'Yedek slaytlar', 'Yedek: arayüz ve soyut sınıf');
    const box = (x, y, w, h, kind, title, lines, fill) => {
      card(slide, x, y, w, h, fill);
      const light = fill !== undefined;
      text(slide, kind, { x: x + 0.15, y: y + 0.1, w: w - 0.3, h: 0.24, fontSize: 10, italic: true, color: light ? C.accent6 : C.accent5 });
      text(slide, title, { x: x + 0.15, y: y + 0.34, w: w - 0.3, h: 0.34, fontSize: 14, bold: true, color: light ? C.background1 : C.text1 });
      if (lines.length) text(slide, lines.join('\n'), { x: x + 0.15, y: y + 0.74, w: w - 0.3, h: lines.length * 0.26, fontFace: MONO, fontSize: 10.5, color: light ? C.background1 : C.text2 });
    };
    box(0.6, 1.6, 4.2, 1.5, 'interface', 'ICodeSmellDetector', ['Rule', 'Detect(context)'], C.text1);
    box(6.2, 1.6, 4.9, 1.75, 'interface : ICodeSmellDetector', 'IRefactoringRule', ['IsMatch(node)', 'Evaluate(node, model, ct)', 'CreateEdit(node, model)'], C.text1);
    arrow(slide, 6.2, 2.35, 4.8, 2.35);
    const detectors = ['LongMethodDetector', 'LongParameterListDetector', 'MagicNumberDetector', 'DeepNestingDetector'];
    for (let i = 0; i < detectors.length; i++) {
      const y = 3.75 + i * 0.68;
      box(0.6, y, 4.2, 0.56, '', '', [], undefined);
      text(slide, detectors[i], { x: 0.75, y, w: 3.9, h: 0.56, fontSize: 13, valign: 'middle' });
    }
    arrow(slide, 2.7, 3.75, 2.7, 3.1);
    box(6.2, 3.75, 4.9, 1.0, 'abstract class', 'FixableRuleBase', ['Detect ortak; kalan üyeler abstract'], C.accent1);
    arrow(slide, 8.65, 3.75, 8.65, 3.35);
    const rules = ['RF001–RF003, RF012  (RefactoringRuleBase ile)', 'UnusedLocalVariableRule · RedundantElseRule', 'RedundantCastRule · UnusedUsingDirectiveRule'];
    for (let i = 0; i < rules.length; i++) {
      const y = 5.1 + i * 0.5;
      card(slide, 6.2, y, 4.9, 0.42);
      text(slide, rules[i], { x: 6.35, y, w: 4.6, h: 0.42, fontSize: 12, valign: 'middle' });
    }
    arrow(slide, 8.65, 5.1, 8.65, 4.75);
    text(slide, 'Arayüz yalnız sözleşmedir. Soyut sınıf ortak kodu da taşır: sekiz kural Detect döngüsünü yeniden yazmaz.', { x: 11.3, y: 1.6, w: 1.43, h: 4.9, fontSize: 12, color: C.text2 });
    slide.addNotes('Yedek slayt: arayüz ile soyut sınıf farkı sorulursa bu iki gerçek örnekle anlatırım. ICodeSmellDetector bir arayüz: yalnızca sözleşme var, Rule özelliği ve Detect metodu. Dört dedektör onu doğrudan uygular. Düzeltme yapabilen kurallar için ikinci bir arayüz var: IRefactoringRule, dedektör sözleşmesini genişletir ve IsMatch, Evaluate, CreateEdit metotlarını ekler. Sekiz kuralın tespit döngüsü aynı olduğu için bu ortak kodu FixableRuleBase soyut sınıfına koydum; kurallar yalnızca kendilerine özgü adımları yazar. Bir düğümü tek bir düğümle değiştiren dört kural, araya giren küçük RefactoringRuleBase sınıfı sayesinde yalnızca CreateReplacement yazar. Yani arayüz "ne yapılacağını", soyut sınıf ayrıca "ortak olan nasıl yapılacağını" verir. Tam sınıf diyagramı Documentation/diagrams/02-class-analysis-engine.png dosyasında. Açılacak dosyalar: RefactorIQ.Languages.CSharp/Detectors/ICodeSmellDetector.cs, Refactoring/IRefactoringRule.cs ve Refactoring/FixableRuleBase.cs.');
  }
  {
    const slide = add('LIGHT', 'Yedek slaytlar', 'Yedek: hocanın örnek projesiyle karşılaştırma');
    const header = (value) => ({ text: value, options: { bold: true, color: HEX.lt1, fill: { color: HEX.dk1 }, fontSize: 13 } });
    const cell = (value) => ({ text: value, options: { fontSize: 12, color: HEX.dk1 } });
    const rows = [
      ['Interfaces / Concrete klasörleri', 'Aynen alındı', 'RefactorIQ.DataAccess/Interfaces ve Concrete'],
      ['IGenericRepository<T>', 'Alındı, yedi metoda indirildi', 'Toplu silme gibi tehlikeli metot yok'],
      ['Açık generic AddScoped kaydı', 'Aynen alındı', 'DataAccessServiceCollectionExtensions'],
      ['Constructor injection, AddDbContext', 'Aynen alındı', 'Tüm servis ve repository sınıfları'],
      ['Controller doğrudan repository kullanır', 'Alınmadı', 'Araya iş katmanı (Business) kondu'],
      ['Varlık API modeli olarak döner', 'Alınmadı', 'DTO\'lara eşlenir; PasswordHash asla dönmez'],
      ['Her metotta SaveChanges', 'Alınmadı', 'IUnitOfWork: bir iş, bir transaction'],
    ];
    slide.addTable([[header('Örnek projedeki kavram'), header('Bizde'), header('Nerede / neden')]].concat(rows.map((row) => row.map(cell))), {
      x: 0.6, y: 1.6, w: 12.13, colW: [4.3, 3.1, 4.73], rowH: 0.55, border: { type: 'solid', pt: 0.75, color: 'CBD5E1' }, valign: 'middle', margin: [0.03, 0.1, 0.03, 0.1], objectName: 'Karşılaştırma tablosu',
    });
    text(slide, 'Örnek depoda lisans bulunmadığı için kaynak kod kopyalanmadı; yalnızca kavramlar alındı.', { x: 0.6, y: 6.25, w: 12.13, h: 0.35, fontSize: 13, italic: true, color: C.text2 });
    slide.addNotes('Yedek slayt: derste gösterdiğiniz örnek projeyle ilişki sorulursa. Kavramları aldım: Interfaces ve Concrete ayrımı, generic repository, açık generic kayıt, constructor injection. Kod kopyalamadım. Üç yerde bilinçli olarak farklı yaptım ve nedenleri sağ sütunda: controller ile repository arasına iş katmanı koydum, varlıkları dışarı vermeyip DTO kullandım ve kaydetmeyi repository\'den alıp Unit of Work\'e verdim. Ayrıntı Documentation/14_TEACHER_COMPARISON.md içinde.');
  }
  {
    const slide = add('LIGHT', 'Yedek slaytlar', 'Yedek: Türkçe arayüz');
    const left = picture(slide, path.join(shots, '14-analyzer-applied-tr.png'), 0.6, 1.6, 5.92, 3.9, 'Türkçe arayüzde düzeltmeleri uygulanmış analiz');
    text(slide, 'Düzeltmeler uygulandıktan sonra', { x: left.x, y: left.y + left.h + 0.15, w: left.w, h: 0.35, fontSize: 15, bold: true });
    const right = picture(slide, path.join(shots, '15-rule-catalog-tr.png'), 6.81, 1.6, 5.92, 3.9, 'Türkçe arayüzde kural kataloğu');
    text(slide, 'Kural kataloğu', { x: right.x, y: right.y + right.h + 0.15, w: right.w, h: 0.35, fontSize: 15, bold: true });
    text(slide, 'Sunucu dilden bağımsızdır: kural kimliği ve hata kodu döner; çeviri arayüzdeki en / tr dosyalarından gelir.', { x: 0.6, y: 6.3, w: 12.13, h: 0.4, fontSize: 13, color: C.text2 });
    slide.addNotes('Yedek slayt: çok dillilik sorulursa. Arayüz İngilizce ve Türkçe; tercih tarayıcıda saklanıyor. Sunucu çeviri yapmıyor: bulgularda kural kimliği, hatalarda kararlı bir kod dönüyor ve arayüz bunları kendi dil dosyalarından çeviriyor. İki dil dosyasının anahtarlarının aynı olduğunu lint adımı denetliyor. Açılacak klasör: RefactorIQ.Presentation/src/i18n/locales.');
  }

  await pres.writeFile({ fileName: output });
  await applyTheme(output, THEME);
  console.log('written', output, JSON.stringify(tests));
}

build().catch((error) => { console.error(error); process.exit(1); });
