// Verifies dist/: every internal href/src resolves to a file, every page has
// title/description/canonical/hreflang/og:image and a zh/en twin, CSP and
// GoatCounter are as expected, new-tab links have noopener, links are https,
// no personal info or local paths are published, and the sitemap matches the pages.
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
// The arrival card tool reads passports on the phone: WebAssembly OCR, a worker and the camera.
// No analytics and no third-party connections there.
const TOOL_CSP = "default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self'; connect-src 'self'; manifest-src 'self'; base-uri 'self'; form-action 'self'; object-src 'none'; upgrade-insecure-requests";
const TOOL_PAGES = ['/tool/arrival/index.html'];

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
// Addresses that may contain a personal name. None now: the arrival tool moved to /tool/arrival/ (2026-12-05).
const ACCEPTED_PERSONAL_URLS = [];
const scrubAccepted = (text) => ACCEPTED_PERSONAL_URLS.reduce((t, u) => t.split(u).join(''), text);
const LOCAL_PATH_RE = /\/Users\/[A-Za-z]|\/home\/(?!box\b)[a-z]|[A-Z]:\\Users\\/;
const pages = new Map(); // rel → { isRedirect, noindex }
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
    for (const m of html.matchAll(/<a\s[^>]*href="https?:\/\/(?!(?:www\.)?agiduet\.com)[^"]*"[^>]*>/g)) {
      if (/xiaohongshu\.com|\/\/agents\.agiduet\.com\//.test(m[0])) continue; // own subdomain (nav) and our social account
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
  const expectedCsp = GAME_PAGES.includes(rel) ? GAME_CSP : TOOL_PAGES.includes(rel) ? TOOL_CSP : SITE_CSP;
  if (!html.includes('<meta http-equiv="Content-Security-Policy" content="' + expectedCsp + '">')) {
    errors.push(`${rel}: missing or unexpected CSP meta`);
  }
  const hasGoat = html.includes('data-goatcounter="https://agiduet.goatcounter.com/count"')
    && html.includes('src="/assets/count.js"');
  if (isRedirect || GAME_PAGES.includes(rel) || TOOL_PAGES.includes(rel)) {
    if (hasGoat) errors.push(`${rel}: GoatCounter snippet must not appear on redirect, game or tool pages`);
  } else if (!hasGoat) {
    errors.push(`${rel}: missing self-hosted GoatCounter snippet`);
  }
  if (/fonts\.googleapis|fonts\.gstatic|<link[^>]+href="https?:\/\/(?!(?:www\.)?agiduet\.com)[^"]+\.(css|js)"/.test(html)) errors.push(`${rel}: external font/stylesheet/script`);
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
  // Personal info: every page, not just the news (the accepted workers.dev link aside).
  const hits = findPersonalInfo(scrubAccepted(html));
  if (hits.length) errors.push(`${rel}: personal or team information is not allowed: ${hits.join(', ')}`);
  if (LOCAL_PATH_RE.test(html)) errors.push(`${rel}: local file path in page`);
  // Every new-tab link keeps window.opener away from the other site; every
  // outbound link and resource is https.
  for (const m of html.matchAll(/<a\s[^>]*target="_blank"[^>]*>/g)) {
    if (!/rel="[^"]*\bnoopener\b/.test(m[0])) errors.push(`${rel}: target="_blank" link without rel="noopener": ${m[0].slice(0, 120)}`);
  }
  for (const m of html.matchAll(/\s(?:href|src|action)="(http:\/\/[^"]*)"/g)) errors.push(`${rel}: non-https link ${m[1]}`);
  if (!/^<!doctype html>\s*<html lang="(zh-CN|en)"/i.test(html)) errors.push(`${rel}: <html> without lang="zh-CN" or lang="en"`);
  const noindex = /<meta name="robots" content="[^"]*noindex/.test(html);
  if (!isRedirect && !/<meta property="og:image" content="https:\/\//.test(html)) errors.push(`${rel}: missing og:image`);
  pages.set(rel, { isRedirect: !!isRedirect, noindex, html });
}

// zh/en parity: each Chinese page (root) has an English twin under /en/ and the
// other way round; both link each other with hreflang. Games and the arrival tool are Chinese-only.
for (const [rel, p] of pages) {
  if (p.isRedirect || p.noindex || rel.startsWith('/play/') || TOOL_PAGES.includes(rel) || rel === '/404.html') continue;
  const twin = rel.startsWith('/en/') ? rel.slice(3) : '/en' + rel;
  const tp = pages.get(twin);
  if (!tp || tp.isRedirect) { errors.push(`${rel}: no ${rel.startsWith('/en/') ? 'Chinese' : 'English'} counterpart at ${twin}`); continue; }
  const url = (r) => site.url + r.replace(/index\.html$/, '');
  for (const [lang, r] of [['zh-CN', rel.startsWith('/en/') ? twin : rel], ['en', rel.startsWith('/en/') ? rel : twin]]) {
    if (!p.html.includes(`<link rel="alternate" hreflang="${lang}" href="${url(r)}">`)) errors.push(`${rel}: missing hreflang="${lang}" → ${url(r)}`);
  }
  if (!new RegExp(`class="lang-switch" href="${twin.replace(/index\.html$/, '')}"`).test(p.html)) errors.push(`${rel}: language switch does not point to ${twin}`);
}

// Personal info / local paths in the other text files we publish.
for (const file of files.filter((f) => /\.(xml|txt|webmanifest|json)$/.test(f) && !f.startsWith(join(dist, 'play')))) {
  const text = await readFile(file, 'utf8');
  const hits = findPersonalInfo(scrubAccepted(text));
  if (hits.length) errors.push(`/${relative(dist, file)}: personal or team information is not allowed: ${hits.join(', ')}`);
}
for (const file of files.filter((f) => /\.(js|css|html)$/.test(f) && (f.startsWith(join(dist, 'play')) || f.startsWith(join(dist, 'tool'))))) {
  const text = await readFile(file, 'utf8');
  // The vendored OCR engine (tool/arrival/ocr/) is Emscripten output: its virtual file system
  // has /home/web_user, which is not a local path. It is still scanned for names.
  const vendored = file.startsWith(join(dist, 'tool', 'arrival', 'ocr'));
  if (/honglei/i.test(scrubAccepted(text)) || (!vendored && LOCAL_PATH_RE.test(text))) errors.push(`/${relative(dist, file)}: personal name or local file path in game or tool file`);
}

if (!existsSync(join(dist, 'assets', 'count.js'))) errors.push('dist/assets/count.js is missing (vendored GoatCounter script)');

const sm = await readFile(join(dist, 'sitemap.xml'), 'utf8');
const locs = [...sm.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
for (const l of locs) if (!resolve(l.slice(site.url.length))) errors.push(`sitemap: ${l} does not exist`);
// …and every indexable page is listed (redirects, 404 and noindex pages are not).
const inSitemap = new Set(locs);
for (const [rel, p] of pages) {
  if (p.isRedirect || p.noindex || rel === '/404.html') continue;
  const url = site.url + rel.replace(/index\.html$/, '');
  if (!inSitemap.has(url)) errors.push(`sitemap: ${url} is missing`);
}


// English news pages (/en/ and /en/news/…) must render English titles and
// summaries, not the Chinese fields. source_name may still be in Chinese.
for (const [rel, p] of pages) {
  if (!/^\/en\/(index\.html|news\/)/.test(rel)) continue;
  for (const m of p.html.matchAll(/<li class="news-item"[^>]*>[\s\S]*?<\/li>/g)) {
    const h3 = /<h3>([\s\S]*?)<\/h3>/.exec(m[0]);
    const sum = /<h3>[\s\S]*?<\/h3>\s*<p>([\s\S]*?)<\/p>/.exec(m[0]);
    const text = `${h3 ? h3[1] : ''} ${sum ? sum[1] : ''}`;
    if (/[\u3400-\u9fff\uf900-\ufaff]/.test(text)) {
      errors.push(`${rel}: English news title/summary still contains Chinese: ${text.trim().slice(0, 80)}`);
    }
  }
}

// Never publish per-assistant MCP or dashboard addresses (agents.agiduet.com/mcp/… or /o/…).
const FORBIDDEN_AGENT_PATH = /agents\.agiduet\.com\/(?:mcp|o)(?:\/|$|\?|#)/i;
for (const file of files) {
  if (!/\.(html|xml|txt|js|css|json|webmanifest|svg|md)$/i.test(file)) continue;
  const text = await readFile(file, 'utf8');
  if (FORBIDDEN_AGENT_PATH.test(text)) {
    errors.push(`/${relative(dist, file)}: must not contain agents.agiduet.com/mcp/ or /o/ addresses`);
  }
}

if (errors.length) { console.error(errors.join('\n')); console.error(`✗ ${errors.length} problem(s)`); process.exit(1); }
console.log(`✓ ${files.length} files, ${links} internal links checked, ${locs.length} sitemap URLs — no problems`);
