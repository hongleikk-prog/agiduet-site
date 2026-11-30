// Verifies dist/: every internal href/src resolves to a file, every page has
// title/description/canonical/hreflang, and sitemap URLs all exist.
// Usage: node scripts/check.mjs   (run after `npm run build`)
import { readdir, readFile, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { site } from '../src/config.mjs';
import { findPersonalInfo } from './news-lib.mjs';

const SITE_CSP = "default-src 'self'; img-src 'self' data: https://agiduet.goatcounter.com; script-src 'self'; style-src 'self'; connect-src 'self' https://agiduet.goatcounter.com; base-uri 'self'; form-action 'self'; object-src 'none'; upgrade-insecure-requests";
const GAME_CSP = "default-src 'self'; img-src 'self' data:; script-src 'self'; style-src 'self' 'unsafe-inline'; style-src-elem 'self'; style-src-attr 'unsafe-inline'; base-uri 'self'; form-action 'self'; object-src 'none'; upgrade-insecure-requests";
const GAME_PAGES = ['/play/wanli/index.html', '/play/ruinsoul/index.html'];

const dist = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');
if (!existsSync(dist)) { console.error('dist/ not found — run `npm run build` first'); process.exit(1); }

const files = [];
const walk = async (d) => { for (const f of await readdir(d)) { const p = join(d, f); (await stat(p)).isDirectory() ? await walk(p) : files.push(p); } };
await walk(dist);

const resolve = (urlPath) => {
  const clean = decodeURIComponent(urlPath.split('#')[0].split('?')[0]);
  const p = join(dist, clean);
  if (clean.endsWith('/')) return existsSync(join(p, 'index.html'));
  return existsSync(p) || existsSync(join(p, 'index.html'));
};

const errors = [];
let links = 0;
for (const file of files.filter((f) => f.endsWith('.html'))) {
  const rel = '/' + relative(dist, file);
  const html = await readFile(file, 'utf8');
  const isRedirect = /<meta http-equiv="refresh" content="0; url=([^"]+)">/.exec(html);
  if (isRedirect) {
    links++;
    if (!isRedirect[1].startsWith('/') || !resolve(isRedirect[1])) errors.push(`${rel}: redirect target ${isRedirect[1]} does not exist`);
  }
  // Outbound links to news sources must not pass referrer-based trust or SEO weight.
  if (rel === '/index.html' || /^\/(en\/)?news\//.test(rel)) {
    for (const m of html.matchAll(/<a\s[^>]*href="https?:\/\/(?!agiduet\.com)[^"]*"[^>]*>/g)) {
      if (/xiaohongshu\.com/.test(m[0])) continue;
      if (!/rel="[^"]*\bnoopener\b[^"]*\bnofollow\b[^"]*"/.test(m[0])) errors.push(`${rel}: news link without rel="noopener nofollow": ${m[0].slice(0, 120)}`);
      if (!/href="https:/.test(m[0])) errors.push(`${rel}: non-https news link`);
    }
  }
  for (const m of html.matchAll(/\s(?:href|src|content)="([^"]+)"/g)) {
    let u = m[1];
    if (u.startsWith(site.url)) u = u.slice(site.url.length) || '/';
    if (!u.startsWith('/') || u.startsWith('//')) continue;
    links++;
    if (!resolve(u)) errors.push(`${rel}: broken internal link ${m[1]}`);
  }
  // in-page anchors
  for (const m of html.matchAll(/href="(\/[^"#]*)?#([^"]+)"/g)) {
    const target = m[1] ? join(dist, m[1], m[1].endsWith('/') ? 'index.html' : '') : file;
    const t = existsSync(target) ? await readFile(target, 'utf8') : '';
    if (!t.includes(`id="${m[2]}"`)) errors.push(`${rel}: missing anchor #${m[2]}`);
  }
  if (!/<title>[^<]+<\/title>/.test(html)) errors.push(`${rel}: missing <title>`);
  if (!/<meta name="description" content="[^"]+"/.test(html)) errors.push(`${rel}: missing description`);
  // Strict CSP everywhere; only the self-hosted game pages listed here get the
  // game CSP (inline style attributes allowed, scripts still 'self' only).
  const expectedCsp = GAME_PAGES.includes(rel) ? GAME_CSP : SITE_CSP;
  if (!html.includes('<meta http-equiv="Content-Security-Policy" content="' + expectedCsp + '">')) {
    errors.push(`${rel}: missing or unexpected CSP meta`);
  }
  const hasGoat = html.includes('data-goatcounter="https://agiduet.goatcounter.com/count"')
    && html.includes('src="/assets/count.js"');
  if (isRedirect || GAME_PAGES.includes(rel)) {
    if (hasGoat) errors.push(`${rel}: GoatCounter snippet must not appear on redirect or game pages`);
  } else if (!hasGoat) {
    errors.push(`${rel}: missing self-hosted GoatCounter snippet`);
  }
  if (/fonts\.googleapis|fonts\.gstatic|<link[^>]+href="https?:\/\/(?!agiduet\.com)[^"]+\.(css|js)"/.test(html)) errors.push(`${rel}: external font/stylesheet/script`);
  if (!html.includes('<meta name="referrer" content="strict-origin-when-cross-origin">')) {
    errors.push(`${rel}: missing referrer meta`);
  }
  if (/<script(?![^>]*\bsrc=)(?![^>]*type="application\/ld\+json")[^>]*>/i.test(html)) {
    errors.push(`${rel}: inline script without src (JSON-LD excepted)`);
  }
  if (/<style[\s>]/i.test(html)) errors.push(`${rel}: inline <style> block`);
  if (rel !== '/404.html') {
    if (!/<link rel="canonical"/.test(html)) errors.push(`${rel}: missing canonical`);
    if (!isRedirect && !/hreflang="x-default"/.test(html)) errors.push(`${rel}: missing hreflang`);
  }
  if (/<h1[\s>]/.test(html) === false) errors.push(`${rel}: missing <h1>`);
  if (/【示例】|example\.com/.test(html)) errors.push(`${rel}: example news data must never be published`);
  if (rel === '/index.html' || /^\/(en\/)?(index\.html|news\/)/.test(rel)) {
    const hits = findPersonalInfo(html);
    if (hits.length) errors.push(`${rel}: personal or team information is not allowed: ${hits.join(', ')}`);
  }
}

if (!existsSync(join(dist, 'assets', 'count.js'))) errors.push('dist/assets/count.js is missing (vendored GoatCounter script)');

const sm = await readFile(join(dist, 'sitemap.xml'), 'utf8');
const locs = [...sm.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
for (const l of locs) if (!resolve(l.slice(site.url.length))) errors.push(`sitemap: ${l} does not exist`);

if (errors.length) { console.error(errors.join('\n')); console.error(`✗ ${errors.length} problem(s)`); process.exit(1); }
console.log(`✓ ${files.length} files, ${links} internal links checked, ${locs.length} sitemap URLs — no problems`);
