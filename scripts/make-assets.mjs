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
import { logoMark, faviconSvg, art } from '../src/art.mjs';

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

function ogHtml({ title, sub, artSvg, accent, serifTitle }) {
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  *{margin:0;box-sizing:border-box}
  body{width:1200px;height:630px;background:#faf7f2;font-family:${sans};color:#17222b;position:relative;overflow:hidden}
  .l{position:absolute;left:72px;top:64px;display:flex;align-items:center;gap:16px;font-size:34px;font-weight:800;letter-spacing:-.5px}
  .l b{color:#e2583e}
  .t{position:absolute;left:72px;top:190px;width:${artSvg ? 560 : 900}px}
  h1{font-size:${serifTitle ? 76 : 68}px;line-height:1.15;font-weight:900;${serifTitle ? `font-family:${serif};letter-spacing:4px;` : 'letter-spacing:-1px;'}}
  p{margin-top:24px;font-size:32px;line-height:1.4;color:${accent};font-weight:700;${serifTitle ? `font-family:${serif};` : ''}}
  .a{position:absolute;right:56px;top:115px;width:520px;height:400px;border-radius:28px;overflow:hidden;box-shadow:0 30px 60px -20px rgba(23,34,43,.35)}
  .a svg{width:100%;height:100%}
  .bar{position:absolute;left:0;right:0;bottom:0;height:14px;background:linear-gradient(90deg,#3cc4a8,#ff8458)}
  .ring{position:absolute;border-radius:50%;border:56px solid;opacity:.16;width:560px;height:560px}
  </style></head><body>
  ${artSvg ? '' : '<span class="ring" style="right:120px;top:20px;border-color:#0b7a6b"></span><span class="ring" style="right:-60px;top:80px;border-color:#d24a30"></span>'}
  <div class="l">${logoMark(64)}<span>Agi<b>Duet</b></span></div>
  <div class="t"><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div>
  ${artSvg ? `<div class="a">${artSvg}</div>` : ''}
  <div class="bar"></div></body></html>`;
}

await mkdir(join(pub, 'og'), { recursive: true });

for (const lang of ['zh', 'en']) {
  const t = content[lang];
  const P = t.products;
  const jobs = {
    home: { title: t.home.h1.join('<br>'), sub: t.tagline, accent: '#d24a30' },
    arrival: { title: P.arrival.h1, sub: P.arrival.name, artSvg: art.arrival, accent: '#2459c9' },
    ruinsoul: { title: P.ruinsoul.h1.replace('：', '：<br>'), sub: P.ruinsoul.sub, artSvg: art.ruinsoul, accent: '#5b46c8', serifTitle: lang === 'zh' },
    wanli: { title: P.wanli.h1, sub: P.wanli.sub, artSvg: art.wanli, accent: '#3f7d2c', serifTitle: lang === 'zh' },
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
const appleHtml = `<!doctype html><html><head><style>*{margin:0}html,body{width:180px;height:180px;background:#17222b;overflow:hidden}svg{width:180px;height:180px;display:block}</style></head><body>${faviconSvg.replace('rx="16"', 'rx="0"')}</body></html>`;
await shot(appleHtml, join(pub, 'apple-touch-icon.png'), 180, 180);
await shot(iconHtml(512).replace('background:transparent', 'background:#17222b').replace('rx="16"', 'rx="0"'), join(pub, 'icon-512.png'), 512, 512);
const ico32 = join(tmp, 'ico32.png');
await shot(iconHtml(32).replace('background:transparent', 'background:#17222b').replace('rx="16"', 'rx="0"'), ico32, 32, 32);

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
