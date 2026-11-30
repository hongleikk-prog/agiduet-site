// Dev-time only: renders Open Graph images and PNG/ICO icons into ./public
// using a local headless Chrome. The regular build does NOT need this —
// the generated files are kept in ./public.
//
// Usage: CHROME=/path/to/chrome node scripts/make-assets.mjs
import { execFileSync } from 'node:child_process';
import { mkdir, writeFile, readFile, rm, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { content } from '../src/content.mjs';
import { logoMark, faviconSvg } from '../src/art.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = join(root, 'public');
const chrome = process.env.CHROME || 'google-chrome';
const tmp = await mkdtemp(join(tmpdir(), 'agiduet-assets-'));

function shot(html, outFile, w, h) {
  const src = join(tmp, 'page.html');
  return writeFile(src, html).then(() =>
    execFileSync(chrome, [
      '--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
      '--force-device-scale-factor=1', `--window-size=${w},${h}`,
      `--screenshot=${outFile}`, `file://${src}`,
    ], { stdio: 'ignore' })
  );
}

const sans = `system-ui, "PingFang SC", "Noto Sans CJK SC", "Noto Sans SC", sans-serif`;
const serif = `"Noto Serif CJK SC", "Songti SC", serif`;

function ogHtml({ title, sub, serifTitle }) {
  // Plain text card: paper background, ink type, one cinnabar rule. No art.
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  *{margin:0;box-sizing:border-box}
  body{width:1200px;height:630px;background:#FAF9F6;font-family:${sans};color:#1C1C1C;position:relative;overflow:hidden}
  .l{position:absolute;left:80px;top:72px;display:flex;align-items:center;gap:16px;font-size:30px;font-weight:600}
  .t{position:absolute;left:80px;top:200px;width:1000px;border-left:6px solid #A8322A;padding-left:32px}
  h1{font-size:${serifTitle ? 72 : 60}px;line-height:1.25;font-weight:700;${serifTitle ? `font-family:${serif};letter-spacing:4px;` : ''}}
  p{margin-top:24px;font-size:30px;line-height:1.5;color:#555350}
  .u{position:absolute;left:80px;bottom:64px;font-size:24px;color:#8A8782}
  </style></head><body>
  <div class="l">${logoMark(56)}<span>AgiDuet</span></div>
  <div class="t"><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div>
  <div class="u">agiduet.com</div></body></html>`;
}

await mkdir(join(pub, 'og'), { recursive: true });

for (const lang of ['zh', 'en']) {
  const t = content[lang];
  const P = t.products;
  const jobs = {
    home: { title: t.home.h1, sub: t.tagline },
    news: { title: t.news.h1, sub: Object.values(t.news.sections).join(' · '), serifTitle: lang === 'zh' },
    arrival: { title: P.arrival.h1, sub: P.arrival.description.split(/[；;.。]/)[0] },
    ruinsoul: { title: P.ruinsoul.h1, sub: P.ruinsoul.lead, serifTitle: lang === 'zh' },
    wanli: { title: P.wanli.h1, sub: P.wanli.row.split(/[。.]/)[0], serifTitle: lang === 'zh' },
  };
  for (const [key, job] of Object.entries(jobs)) {
    const file = join(pub, 'og', `${key}-${lang}.png`);
    await shot(ogHtml(job), file, 1200, 630);
    console.log('og', file);
  }
}

// Icons
const iconHtml = (size) => `<!doctype html><html><head><style>*{margin:0}html,body{width:${size}px;height:${size}px;background:transparent;overflow:hidden}svg{width:${size}px;height:${size}px;display:block}</style></head><body>${faviconSvg}</body></html>`;
// apple-touch-icon: full-bleed square (iOS rounds corners itself)
const appleHtml = `<!doctype html><html><head><style>*{margin:0}html,body{width:180px;height:180px;background:#1C1C1C;overflow:hidden}svg{width:180px;height:180px;display:block}</style></head><body>${faviconSvg.replace('rx="8"', 'rx="0"')}</body></html>`;
await shot(appleHtml, join(pub, 'apple-touch-icon.png'), 180, 180);
await shot(iconHtml(512).replace('background:transparent', 'background:#1C1C1C').replace('rx="8"', 'rx="0"'), join(pub, 'icon-512.png'), 512, 512);
const ico32 = join(tmp, 'ico32.png');
await shot(iconHtml(32).replace('background:transparent', 'background:#1C1C1C').replace('rx="8"', 'rx="0"'), ico32, 32, 32);

// Wrap the 32px PNG in an ICO container (PNG-in-ICO is supported by all modern browsers).
const png = await readFile(ico32);
const header = Buffer.alloc(22);
header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(1, 4);
header.writeUInt8(32, 6); header.writeUInt8(32, 7); header.writeUInt8(0, 8); header.writeUInt8(0, 9);
header.writeUInt16LE(1, 10); header.writeUInt16LE(32, 12);
header.writeUInt32LE(png.length, 14); header.writeUInt32LE(22, 18);
await writeFile(join(pub, 'favicon.ico'), Buffer.concat([header, png]));

await rm(tmp, { recursive: true, force: true });
console.log('icons done');
