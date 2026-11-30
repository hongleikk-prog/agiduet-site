// Decode text-encoded icons, OG images and product screenshots into public/ so the regular
// build does not need Chrome or binary files in git.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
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
  ['assets/bin/shots/arrival-tool.webp.b64', 'public/assets/shots/arrival-tool.webp'],
  ['assets/bin/shots/arrival-shop.webp.b64', 'public/assets/shots/arrival-shop.webp'],
  ['assets/bin/shots/wanli-title.webp.b64', 'public/assets/shots/wanli-title.webp'],
  ['assets/bin/shots/wanli-story.webp.b64', 'public/assets/shots/wanli-story.webp'],
  ['assets/bin/shots/wanli-kb.webp.b64', 'public/assets/shots/wanli-kb.webp'],
];

for (const [src, dest] of assets) {
  const input = join(root, src);
  const output = join(root, dest);
  await mkdir(dirname(output), { recursive: true });
  const b64 = (await readFile(input, 'utf8')).replace(/\s+/g, '');
  await writeFile(output, Buffer.from(b64, 'base64'));
}
