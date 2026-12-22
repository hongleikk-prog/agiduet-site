// Decode text-encoded icons, OG images and product screenshots into public/ so the regular
// build does not need Chrome or binary files in git.
import { readFile, writeFile, mkdir, readdir, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const assets = [
  ['assets/bin/apple-touch-icon.png.b64', 'public/apple-touch-icon.png'],
  ['assets/bin/favicon.ico.b64', 'public/favicon.ico'],
  ['assets/bin/icon-512.png.b64', 'public/icon-512.png'],
  ['assets/bin/og/arrival-en.png.b64', 'public/og/arrival-en.png'],
  ['assets/bin/og/arrival-zh.png.b64', 'public/og/arrival-zh.png'],
  ['assets/bin/og/home-en.png.b64', 'public/og/home-en.png'],
  ['assets/bin/og/home-zh.png.b64', 'public/og/home-zh.png'],
  ['assets/bin/og/ruinsoul-en.png.b64', 'public/og/ruinsoul-en.png'],
  ['assets/bin/og/ruinsoul-zh.png.b64', 'public/og/ruinsoul-zh.png'],
  ['assets/bin/og/wanli-en.png.b64', 'public/og/wanli-en.png'],
  ['assets/bin/og/wanli-zh.png.b64', 'public/og/wanli-zh.png'],
  ['assets/bin/og/news-en.png.b64', 'public/og/news-en.png'],
  ['assets/bin/og/news-zh.png.b64', 'public/og/news-zh.png'],
  ['assets/bin/shots/arrival-tool.webp.b64', 'public/assets/shots/arrival-tool.webp'],
  ['assets/bin/shots/arrival-shop.webp.b64', 'public/assets/shots/arrival-shop.webp'],
  ['assets/bin/shots/wanli-title.webp.b64', 'public/assets/shots/wanli-title.webp'],
  ['assets/bin/shots/wanli-story.webp.b64', 'public/assets/shots/wanli-story.webp'],
  ['assets/bin/shots/wanli-kb.webp.b64', 'public/assets/shots/wanli-kb.webp'],
  ['assets/bin/shots/ruinsoul-home.webp.b64', 'public/assets/shots/ruinsoul-home.webp'],
  // 灵犀首页（Gemini 设计，云雾朱砂）：1.3 网页测试版真机截图、分享图和图标
  ['assets/bin/shots/lingxi-zh-ink.webp.b64', 'public/assets/shots/lingxi-zh-ink.webp'],
  ['assets/bin/shots/lingxi-zh-glow.webp.b64', 'public/assets/shots/lingxi-zh-glow.webp'],
  ['assets/bin/shots/lingxi-zh-blocks.webp.b64', 'public/assets/shots/lingxi-zh-blocks.webp'],
  ['assets/bin/shots/lingxi-en-ink.webp.b64', 'public/assets/shots/lingxi-en-ink.webp'],
  ['assets/bin/shots/lingxi-en-glow.webp.b64', 'public/assets/shots/lingxi-en-glow.webp'],
  ['assets/bin/shots/lingxi-en-blocks.webp.b64', 'public/assets/shots/lingxi-en-blocks.webp'],
  // 1.3 默认的黑白配色（登录页，黑夜，2026-12-22 截自线上网页版）
  ['assets/bin/shots/lingxi-day-night.webp.b64', 'public/assets/shots/lingxi-day-night.webp'],
  ['assets/bin/og/lingxi-zh.png.b64', 'public/og/lingxi-zh.png'],
  ['assets/bin/og/lingxi-en.png.b64', 'public/og/lingxi-en.png'],
  ['assets/bin/icons/lingxi-96.png.b64', 'public/assets/icons/lingxi-96.png'],
  // Synxi（灵犀英文名）首页：黑底白色双气泡图标和黑白分享图
  ['assets/bin/icons/synxi-96.png.b64', 'public/assets/icons/synxi-96.png'],
  ['assets/bin/icons/synxi-192.png.b64', 'public/assets/icons/synxi-192.png'],
  ['assets/bin/og/synxi-zh.png.b64', 'public/og/synxi-zh.png'],
  ['assets/bin/og/synxi-en.png.b64', 'public/og/synxi-en.png'],
  // 两个游戏「添加到主屏幕」用的图标
  ['assets/bin/icons/wanli-512.png.b64', 'public/play/wanli/icon-512.png'],
  ['assets/bin/icons/wanli-180.png.b64', 'public/play/wanli/apple-touch-icon.png'],
  ['assets/bin/icons/ruinsoul-512.png.b64', 'public/play/ruinsoul/icon-512.png'],
  ['assets/bin/icons/ruinsoul-180.png.b64', 'public/play/ruinsoul/apple-touch-icon.png'],
];

for (const [src, dest] of assets) {
  const input = join(root, src);
  const output = join(root, dest);
  await mkdir(dirname(output), { recursive: true });
  const b64 = (await readFile(input, 'utf8')).replace(/\s+/g, '');
  await writeFile(output, Buffer.from(b64, 'base64'));
}

// 墟界仙踪 web build: config JSON, lazy chunks and WebP art ship as one tar.gz, split
// into base64 parts (assets/bin/ruinsoul/part-NN.b64). game.js / game.css are plain
// files in public/play/ruinsoul/assets/. Extracted into public/play/ruinsoul/.
const partsDir = join(root, 'assets/bin/ruinsoul');
if (existsSync(partsDir)) {
  const parts = (await readdir(partsDir)).filter((f) => /^part-\d+\.b64$/.test(f)).sort();
  // Parts are plain byte splits of one base64 text: join first, then decode.
  let b64 = '';
  for (const f of parts) b64 += await readFile(join(partsDir, f), 'utf8');
  const tgz = join(root, 'assets/bin/ruinsoul/.web.tgz');
  await writeFile(tgz, Buffer.from(b64.replace(/\s+/g, ''), 'base64'));
  const dest = join(root, 'public/play/ruinsoul');
  for (const d of ['art', 'config']) await rm(join(dest, d), { recursive: true, force: true });
  await mkdir(dest, { recursive: true });
  execFileSync('tar', ['xzf', tgz, '-C', dest]);
  await rm(tgz);
}
