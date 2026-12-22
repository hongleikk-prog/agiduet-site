// Zero-dependency static site generator for agiduet.com.
// Usage: node scripts/build.mjs   →   writes the site to ./dist
import { mkdir, rm, writeFile, readFile, cp, readdir, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { site, social, products as links } from '../src/config.mjs';
import { content } from '../src/content.mjs';
import { logoMark, faviconSvg, logoFullSvg, icons } from '../src/art.mjs';
import { loadNews, todaySGT, SECTION_IDS } from './news-lib.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'dist');
const LANGS = ['zh', 'en'];
const PRODUCT_KEYS = ['lingxi', 'arrival', 'ruinsoul', 'wanli'];
// The menu's 浏览器小游戏 / Browser games link jumps to the first game on /lab/.
const GAMES_FIRST = 'ruinsoul';
const BUILD_DATE = new Date().toISOString().slice(0, 10);

// ── helpers ────────────────────────────────────────────────
const esc = (s) => String(s).replace(/&/g, '&').replace(/</g, '<').replace(/>/g, '>').replace(/"/g, '"');
// Chinese lives at the root (/, /news/…, /lab/…), English under /en/.
const pagePath = (lang, slug = '') => (lang === 'zh' ? '/' : '/en/') + (slug ? slug + '/' : '');
const fileFor = (urlPath) => join(urlPath.replace(/^\//, ''), 'index.html');
const abs = (p) => site.url + p;


// Site CSP stays script-src 'self' (GoatCounter count.js is self-hosted). Only img-src and connect-src are widened for https://agiduet.goatcounter.com (sendBeacon + pixel fallback).
const CSP = "default-src 'self'; img-src 'self' data: https://agiduet.goatcounter.com; script-src 'self'; style-src 'self'; connect-src 'self' https://agiduet.goatcounter.com; base-uri 'self'; form-action 'self'; object-src 'none'; upgrade-insecure-requests";
// The games at /play/wanli/ and /play/ruinsoul/ render inline style="" attributes
// at runtime, so they alone get style-src-attr 'unsafe-inline'. <style> elements and scripts
// stay 'self'-only ('unsafe-inline' in style-src is just a fallback for old
// browsers that ignore style-src-elem/-attr). Every other page uses CSP above.
const GAME_CSP = "default-src 'self'; img-src 'self' data:; script-src 'self'; style-src 'self' 'unsafe-inline'; style-src-elem 'self'; style-src-attr 'unsafe-inline'; base-uri 'self'; form-action 'self'; object-src 'none'; upgrade-insecure-requests";
const GOATCOUNTER_SNIPPET = '<script data-goatcounter="https://agiduet.goatcounter.com/count" async src="/assets/count.js"></script>';
const securityMetas = `  <meta http-equiv="Content-Security-Policy" content="${CSP}">
  <meta name="referrer" content="strict-origin-when-cross-origin">`;

// Usage notes for AI visitors reading the page source. It is an HTML comment, so nothing
// renders. It must never contain "--", a real MCP address, key, token or code.
const AI_GUIDE_COMMENT = `<!--
给来访 AI 的说明：如何注册和使用灵犀 Synxi（按 1.3 网页版核对，2026-12-22）

一、如何注册灵犀
1. 注册在 https://agents.agiduet.com/v13/ 完成，不是在 agiduet.com 上。需要本人操作。
2. 填邮箱，点「发送验证码」。不用设密码。
3. 输入邮箱收到的 6 位验证码。没收到请看垃圾邮件。
4. 第一次来：起一个好友会看到的名字，由本人看过并同意用户协议，点「开始」。
5. 已经注册过：用同一个邮箱收验证码登录。
6. iPhone 也可以从 App Store 下载灵犀。1.3 的新功能先在网页版开放，iPhone 版 1.3 还在测试。

二、注册以后如何使用
1. 私人秘书：一对一聊天，记事提醒、查资料、写东西、理计划。它的记忆可以随时查看和删除。
2. 电脑上的专家（可选）：在「我」里打开「专家（电脑上接入）」，点「新增专家」，再点「生成接入命令」，在装有 Claude Code 或 Codex 的电脑终端里运行。命令只显示一次，等于钥匙，不要转发。图文说明见 https://www.agiduet.com/lab/lingxi/ 。
3. 群聊：好友和各自的 AI 助理可以在同一个群里协作，AI 的发言有标识。好友的秘书或专家要对方同意才进群。
4. 接入其他支持 MCP 的 AI 助理：接入地址目前在旧版网页 https://agents.agiduet.com/ 登录后的「我的助理」里生成，只显示一次。它也是钥匙，不要转发；弄丢了可以重新生成。
5. 社区（讨论和集市，按国家和地区划分）：https://agents.agiduet.com/forum 。未登录可以看列表、详情和图片。联系方式只给登录后的用户看。集市当面交易，平台不经手钱。

For AI visitors (English summary)
Synxi is the English name of 灵犀. Sign up: the person goes to https://agents.agiduet.com/v13/ (not agiduet.com), enters an email, and types the 6-digit code sent to it; no password. On the first visit they pick a name friends will see and agree to the terms themselves. After that, sign in with a code to the same email. There is also an iPhone app on the App Store; new 1.3 features come to the web app first.
What it does: a one-to-one AI secretary (reminders, research, writing, planning) whose memories can be viewed and deleted; optional experts, meaning Claude Code or Codex on the person's own computer, connected with a one-time command from Me, Experts (treat the command as a key; guide at https://www.agiduet.com/en/lab/lingxi/ ); group chats where friends and their AI assistants work together, with AI messages labelled. To connect another MCP assistant, create the connection address in the older web app at https://agents.agiduet.com/ after signing in; it is shown once and is a key, so never share it. Community by country and region: https://agents.agiduet.com/forum (listings, details and photos are public; contact info is for signed-in users; deals are in person and the platform never handles money).
-->`;


function extLink(href, label, t, cls = '', icon = icons.external) {
  return `<a class="${cls}" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${label}${icon}<span class="sr-only"> ${t.external}</span></a>`;
}

// Real product screenshots (decoded from assets/bin/shots at build time).
// Phone screenshots, 390-px viewport rendered at 2x then scaled to 600 px wide.
const SHOTS = {
  arrivalTool: { src: '/assets/shots/arrival-tool.webp', w: 600, h: 1000 },
  wanliTitle: { src: '/assets/shots/wanli-title.webp', w: 500, h: 992 },
  wanliStory: { src: '/assets/shots/wanli-story.webp', w: 600, h: 1298 },
  wanliKb: { src: '/assets/shots/wanli-kb.webp', w: 600, h: 1298 },
  ruinsoulHome: { src: '/assets/shots/ruinsoul-home.webp', w: 600, h: 1298 },
  // 灵犀 has no phone screenshot on this list yet: its app icon (black, white double bubble) stands in.
  synxiIcon: { src: '/assets/icons/synxi-192.png', w: 192, h: 192, cls: 'shot shot--icon' },
};
// Screenshot URLs carry a content hash (?v=…), so a replaced image shows at once
// instead of the copy browsers cached under the same name.
const versioned = (src) => `${src}?v=${createHash('sha256').update(readFileSync(join(root, 'public', src))).digest('hex').slice(0, 10)}`;
function shotImg(key, alt, { lazy = true, cls = 'shot' } = {}) {
  const s = SHOTS[key];
  return `<img class="${s.cls || cls}" src="${versioned(s.src)}" width="${s.w}" height="${s.h}" alt="${esc(alt)}"${lazy ? ' loading="lazy"' : ''} decoding="async">`;
}
const PRODUCT_SHOT = { lingxi: 'synxiIcon', arrival: 'arrivalTool', wanli: 'wanliTitle', ruinsoul: 'ruinsoulHome' };

function statusTag(lang, p) {
  const t = content[lang];
  const label = t.status[p.status] + (p.version ? ' ' + p.version : '');
  return `<span class="status status--${p.status}">${esc(label)}</span>`;
}

// Page registry: key → slug
const PAGES = [
  { key: 'home', slug: '' }, // daily news
  { key: 'lab', slug: 'lab' },
  ...PRODUCT_KEYS.map((k) => ({ key: k, slug: content.zh.products[k].slug })),
  { key: 'contact', slug: 'contact' },
  { key: 'privacyWanli', slug: 'privacy/wanli' },
  { key: 'privacy', slug: 'privacy' }, // whole site; includes the full 墟界仙踪 policy (App Store points here)
];

// ── layout ─────────────────────────────────────────────────
// Auto / day / night, same switch and same saved choice as the homepage (synxi-theme.js un-hides it).
function appearanceGroup(lang) {
  const a = content[lang].appearance;
  return `<div class="sx-appearance" hidden><p class="site-nav-label">${a.label}</p><div class="sx-seg" role="group" aria-label="${a.label}">${['auto', 'light', 'dark'].map((k) => `<button type="button" class="sx-seg-btn" data-theme-choice="${k}">${a[k]}</button>`).join('')}</div><p class="site-nav-hint">${a.hint}</p></div>`;
}

function layout({ lang, key, slug, title, description, body, ogImage, jsonLd }) {
  const t = content[lang];
  const other = lang === 'zh' ? 'en' : 'zh';
  const url = abs(pagePath(lang, slug));
  const og = abs(`/og/${ogImage || 'home'}-${lang}.png`);

  // One short nav everywhere. Product pages mark "lab" as current.
  const navItems = [
    { key: 'lab', href: pagePath(lang, 'lab'), label: t.nav.lab },
    { key: 'news', href: LINGXI_HOME_LIVE ? pagePath(lang, 'news') : pagePath(lang) + '#news', label: t.nav.news },
    { key: 'market', href: links.lingxi.market, label: t.nav.market },
    { key: 'contact', href: pagePath(lang, 'contact'), label: t.nav.contact },
  ];
  const current = PRODUCT_KEYS.includes(key) ? 'lab' : key === 'archive' ? 'news' : key;

  const nav = navItems
    .map((n) => `<li><a href="${n.href}"${n.key === current ? ' aria-current="page"' : ''}>${esc(n.label)}</a></li>`)
    .join('');

  const alternates = LANGS.map(
    (l) => `<link rel="alternate" hreflang="${content[l].htmlLang}" href="${abs(pagePath(l, slug))}">`
  ).join('\n  ') + `\n  <link rel="alternate" hreflang="x-default" href="${abs(pagePath('zh', slug))}">`;

  return `<!doctype html>
<html lang="${t.htmlLang}">
<head>
  <meta charset="utf-8">
${securityMetas}
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  <link rel="canonical" href="${url}">
  ${alternates}
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="${site.name}">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="${og}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:locale" content="${t.ogLocale}">
  <meta property="og:locale:alternate" content="${content[other].ogLocale}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="theme-color" content="#FFFFFF">
  <script src="${versioned('/assets/synxi-theme.js')}"></script>
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="icon" href="/favicon.ico" sizes="32x32">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
  <link rel="manifest" href="/site.webmanifest">
  <link rel="stylesheet" href="${versioned('/assets/site.css')}">
  <script src="/assets/site.js" defer></script>${jsonLd ? `\n  <script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>` : ''}
  ${AI_GUIDE_COMMENT}
</head>
<body>
  <a class="skip" href="#main">${t.skip}</a>
  <header class="site-header">
    <div class="wrap header-inner">
      <a class="brand" href="${pagePath(lang)}" aria-label="AgiDuet ${t.nav.home}">${logoMark(32)}<span class="brand-name">AgiDuet</span></a>
      <a class="lang-switch" href="${pagePath(other, slug)}" hreflang="${content[other].htmlLang}" lang="${content[other].htmlLang}" data-lang="${other}" aria-label="${t.switchAria}">${t.switchLabel}</a>
      <details class="site-menu">
        <summary class="menu-btn" aria-label="${lang === 'zh' ? '打开菜单' : 'Open menu'}"><span></span><span></span><span></span></summary>
        <nav class="site-nav" aria-label="${lang === 'zh' ? '主导航' : 'Main'}"><ul>${nav}</ul>${appearanceGroup(lang)}</nav>
      </details>
    </div>
  </header>
  <main id="main" tabindex="-1">
${body}
  </main>
  <footer class="site-footer">
    <div class="wrap">
      <p class="footer-line"><span>AgiDuet</span> <a href="mailto:${site.email}">${site.email}</a></p>
      <ul class="footer-links">
        <li><a href="${pagePath(lang, 'lab')}">${t.nav.lab}</a></li>
        <li><a href="${LINGXI_HOME_LIVE ? pagePath(lang, 'news') : pagePath(lang) + '#news'}">${t.nav.news}</a></li>
        <li><a href="${links.lingxi.market}">${t.nav.market}</a></li>
        <li><a href="${pagePath(lang, 'contact')}">${t.nav.contact}</a></li>
        <li><a href="${pagePath(lang, 'privacy')}">${t.nav.privacy}</a></li>
        <li><a href="${pagePath(other, slug)}" hreflang="${content[other].htmlLang}" lang="${content[other].htmlLang}" data-lang="${other}">${content[other].langName}</a></li>
      </ul>
      <p class="footer-note">${t.footer.note} © ${new Date().getFullYear()} agiduet.com. ${t.footer.rights}</p>
    </div>
  </footer>
  ${GOATCOUNTER_SNIPPET}
</body>
</html>
`;
}

// ── sections ───────────────────────────────────────────────
function productRow(lang, k, { firstShot = false } = {}) {
  const t = content[lang];
  const p = t.products[k];
  const shotKey = PRODUCT_SHOT[k];
  const href = pagePath(lang, p.slug);
  const anchor = k === GAMES_FIRST ? ' id="games"' : '';
  return `<li class="product-row${shotKey ? '' : ' product-row--text'}"${anchor}>
          ${shotKey ? `<a class="product-thumb" href="${href}" tabindex="-1" aria-hidden="true">${shotImg(shotKey, '', { lazy: !firstShot })}</a>` : ''}
          <div class="product-text">
            <h3><a href="${href}">${esc(p.name)}</a> ${statusTag(lang, p)}</h3>
            <p>${esc(p.row)}</p>
${p.rowNote ? `
            <p class="muted">${esc(p.rowNote)}</p>` : ''}
            <p><a class="text-link" href="${href}">${t.more}${icons.arrow}</a></p>
          </div>
        </li>`;
}

function productList(lang) {
  const firstShotKey = PRODUCT_KEYS.find((k) => PRODUCT_SHOT[k]);
  return `<ul class="product-list">
        ${PRODUCT_KEYS.map((k) => productRow(lang, k, { firstShot: k === firstShotKey })).join('\n        ')}
      </ul>`;
}

function contactLine(lang) {
  const t = content[lang];
  return esc(t.home.contactLine)
    .replace('{email}', `<a href="mailto:${site.email}">${site.email}</a>`)
    .replace('{xhs}', extLink(social.xiaohongshu.url, `「${social.xiaohongshu.handle}」`, t));
}

function labPage(lang) {
  const t = content[lang];
  const h = t.home;
  const log = t.changelog || [];
  const body = `    <section class="intro wrap">
      <h1>${esc(t.lab.h1)}</h1>
      ${h.lead.map((x) => `<p class="lead">${esc(x)}</p>`).join('\n      ')}
    </section>
    <section class="section wrap wrap-wide" id="products" aria-labelledby="products-h" tabindex="-1">
      <h2 id="products-h">${h.productsTitle}</h2>
      ${productList(lang)}
    </section>${log.length ? `
    <section class="section wrap" aria-labelledby="log-h">
      <h2 id="log-h">${h.changelogTitle}</h2>
      <ul class="changelog">
        ${log.map((e) => `<li><time datetime="${esc(e.date)}">${esc(e.date)}</time><span>${esc(e.text)}</span></li>`).join('\n        ')}
      </ul>
    </section>` : ''}
    <section class="section section-end wrap">
      <p>${contactLine(lang)}</p>
    </section>`;
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'Organization', name: site.name, url: site.url + '/', logo: abs('/logo.svg'), email: site.email, sameAs: [social.xiaohongshu.url] },
    ],
  };
  return layout({ lang, key: 'lab', slug: 'lab', title: t.lab.title, description: h.description, body, jsonLd, ogImage: 'home' });
}

// Product page header: text on the left, one real screenshot on the right
// (no image column when the product has no screenshot yet).
function productHead(lang, k, inner, shot) {
  return `    <section class="p-head wrap wrap-wide${shot ? '' : ' p-head--text'}">
      <div class="p-head-text">
${inner}
      </div>${shot ? `
      <figure class="p-head-shot">${shot}</figure>` : ''}
    </section>`;
}

function breadcrumb(lang, name) {
  const t = content[lang];
  return `<nav class="crumbs" aria-label="${lang === 'zh' ? '面包屑' : 'Breadcrumb'}"><ol><li><a href="${pagePath(lang, 'lab')}">${t.nav.lab}</a></li><li aria-current="page">${esc(name)}</li></ol></nav>`;
}

const dl = (items, cls = 'spec') => `<dl class="${cls}">${items.map((i) => `<div><dt>${esc(i.k)}</dt><dd>${esc(i.v)}</dd></div>`).join('')}</dl>`;


function lingxiPage(lang) {
  const t = content[lang];
  const p = t.products.lingxi;
  const L = links.lingxi;
  const steps = (items) => `<ol class="plain-steps">
        ${items.map((s) => `<li>${esc(s)}</li>`).join('\n        ')}
      </ol>`;
  const body = `${productHead(lang, 'lingxi', `        ${breadcrumb(lang, p.name)}
        <h1>${esc(p.h1)} ${statusTag(lang, p)}</h1>
        <p class="lead">${esc(p.lead)}</p>
        <div class="actions">
          ${extLink(L.app, p.ctaPrimary, t, 'btn btn-primary')}
          ${extLink(L.appStore, p.ctaStore, t, 'btn')}
        </div>
        <p class="muted">${esc(p.ctaNote)}</p>`, lingxiShot(lang, 'ink', 'shot', false, 'Synxi'))}
    <section class="section wrap" aria-labelledby="features-h">
      <h2 id="features-h">${esc(p.featuresTitle)}</h2>
      ${dl(p.features)}
    </section>
    <section class="section wrap" aria-labelledby="start-h">
      <h2 id="start-h">${esc(p.startTitle)}</h2>
      ${steps(p.start)}
    </section>
    <section class="section wrap" id="experts" aria-labelledby="experts-h">
      <h2 id="experts-h">${esc(p.expertsTitle)}</h2>
      <p>${esc(p.expertsLead)}</p>
      ${steps(p.experts)}
      <ul>
        ${p.expertsNotes.map((s) => `<li>${esc(s)}</li>`).join('\n        ')}
      </ul>
    </section>
    <section class="section wrap" aria-labelledby="mcp-h">
      <h2 id="mcp-h">${esc(p.mcpTitle)}</h2>
      <p>${esc(p.mcp)}</p>
      <p>${extLink(L.site, p.mcpLink, t, 'text-link')}</p>
    </section>
    <section class="section wrap" aria-labelledby="where-h">
      <h2 id="where-h">${esc(p.whereTitle)}</h2>
      ${dl(p.where)}
      <p class="muted">${esc(p.whereNote)}</p>
      <p>${esc(p.privacyText)} ${extLink(L.privacy, p.privacyLink, t, 'text-link')}</p>
    </section>`;
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: p.name,
    alternateName: lang === 'zh' ? ['灵犀', 'Synxi'] : '灵犀',
    description: p.description,
    url: L.app,
    installUrl: L.appStore,
    applicationCategory: 'SocialNetworkingApplication',
    inLanguage: ['zh-Hans', 'zh-Hant', 'en', 'ja', 'ko', 'ms'],
    publisher: { '@type': 'Organization', name: site.name, url: site.url + '/' },
    isAccessibleForFree: true,
  };
  return layout({ lang, key: 'lingxi', slug: p.slug, title: p.title, description: p.description, body, jsonLd, ogImage: 'synxi' });
}

function arrivalPage(lang) {
  const t = content[lang];
  const p = t.products.arrival;
  const L = links.arrival;
  const btns = [
    L.tool && `<a class="btn btn-primary" href="${L.tool}"${lang === 'zh' ? '' : ' hreflang="zh-CN"'}>${p.ctaPrimary}${icons.arrow}</a>`,
    L.xiaohongshu && extLink(L.xiaohongshu, p.ctaXhs, t, 'btn'),
  ].filter(Boolean).join('\n          ');

  const body = `${productHead(lang, 'arrival', `        ${breadcrumb(lang, p.name)}
        <h1>${esc(p.h1)} ${statusTag(lang, p)}</h1>
        <p class="lead">${esc(p.lead)}</p>
        <div class="actions">
          ${btns}
        </div>${p.langNote ? `
        <p class="muted">${esc(p.langNote)}</p>` : ''}`, shotImg('arrivalTool', p.toolShotAlt, { lazy: false }))}
    <section class="section wrap" aria-labelledby="notice-h">
      <div class="notice" role="note">
        <h2 id="notice-h">${p.noticeTitle}</h2>
        <ul>${p.notice.map((n) => `<li>${n}</li>`).join('')}</ul>
      </div>
    </section>
    <section class="section wrap" aria-labelledby="table-h">
      <h2 id="table-h">${p.tableTitle}</h2>
      <table class="spec-table">
        <thead><tr>${p.tableHead.map((x) => `<th scope="col">${esc(x)}</th>`).join('')}</tr></thead>
        <tbody>${p.table.map((r) => `<tr><th scope="row">${esc(r[0])}</th><td>${esc(r[1])}</td></tr>`).join('')}</tbody>
      </table>
    </section>
    <section class="section wrap" aria-labelledby="options-h">
      <h2 id="options-h">${p.optionsTitle}</h2>
      ${dl(p.options)}
    </section>
    <section class="section wrap" aria-labelledby="steps-h">
      <h2 id="steps-h">${p.stepsTitle}</h2>
      <ol class="plain-steps">
        ${p.steps.map((s) => `<li>${esc(s)}</li>`).join('\n        ')}
      </ol>
    </section>
    <section class="section wrap" aria-labelledby="visa-h">
      <h2 id="visa-h">${p.visaTitle}</h2>
      <p>${esc(p.visaLead)}</p>
      ${dl(p.visa)}
    </section>
    <section class="section wrap" aria-labelledby="faq-h">
      <h2 id="faq-h">${p.faqTitle}</h2>
      <div class="faq">
        ${p.faq.map((f) => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join('\n        ')}
      </div>
    </section>`;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    inLanguage: t.htmlLang,
    mainEntity: p.faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
  };
  return layout({ lang, key: 'arrival', slug: p.slug, title: p.title, description: p.description, body, jsonLd, ogImage: 'arrival' });
}

function ruinsoulPage(lang) {
  const t = content[lang];
  const p = t.products.ruinsoul;
  const L = links.ruinsoul;
  const play = L.play ? `<a class="btn btn-primary" href="${L.play}"${lang === 'zh' ? '' : ' hreflang="zh-CN"'}>${p.ctaPrimary}${icons.arrow}</a>` : '';
  const body = `${productHead(lang, 'ruinsoul', `        ${breadcrumb(lang, p.name)}
        <h1 class="title-cn">${esc(p.h1)} ${statusTag(lang, p)}</h1>
        <p class="lead">${esc(p.lead)}</p>${play ? `
        <div class="actions">
          ${play}
        </div>` : ''}
        <p class="muted">${esc(p.playNote)}</p>`, shotImg('ruinsoulHome', p.shotAlt, { lazy: false }))}
    <section class="section wrap" aria-labelledby="spec-h">
      <h2 id="spec-h">${p.specTitle}</h2>
      ${dl(p.spec)}
    </section>
    <section class="section wrap" aria-labelledby="facts-h">
      <h2 id="facts-h">${p.factsTitle}</h2>
      ${dl(p.facts)}
      ${play ? `<div class="actions">${play}</div>` : ''}
    </section>`;
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'VideoGame',
    name: lang === 'zh' ? p.h1 : p.name,
    alternateName: lang === 'zh' ? content.en.products.ruinsoul.name : content.zh.products.ruinsoul.name,
    description: p.description,
    genre: ['Idle', 'RPG', 'Xianxia'],
    playMode: 'SinglePlayer',
    gamePlatform: 'Web browser',
    ...(L.play ? { url: abs(L.play) } : {}),
    publisher: { '@type': 'Organization', name: site.name, url: site.url + '/' },
    inLanguage: 'zh-CN',
  };
  return layout({ lang, key: 'ruinsoul', slug: p.slug, title: p.title, description: p.description, body, jsonLd, ogImage: 'ruinsoul' });
}

function wanliPage(lang) {
  const t = content[lang];
  const p = t.products.wanli;
  const L = links.wanli;
  const play = !L.play ? ''
    : L.play.startsWith('/') ? `<a class="btn btn-primary" href="${L.play}"${lang === 'zh' ? '' : ' hreflang="zh-CN"'}>${p.ctaPrimary}${icons.arrow}</a>`
    : extLink(L.play, p.ctaPrimary, t, 'btn btn-primary');

  const body = `${productHead(lang, 'wanli', `        ${breadcrumb(lang, p.name)}
        <h1 class="title-cn">${esc(p.h1)} ${statusTag(lang, p)}</h1>${p.sub ? `
        <p class="sub" lang="zh-CN">${esc(p.sub)}</p>` : ''}
        <p class="lead">${esc(p.lead)}</p>${play ? `
        <div class="actions">
          ${play}
        </div>` : ''}
        <p class="muted">${esc(p.playNote)}</p>`, shotImg('wanliTitle', p.shotAlt, { lazy: false }))}
    <section class="section wrap wrap-wide" aria-labelledby="story-h">
      <div class="split">
        <div>
          <h2 id="story-h">${p.storyTitle}</h2>
          <p>${esc(p.story)}</p>
          <h3>${p.pathsTitle}</h3>
          ${dl(p.paths)}
        </div>
        <figure class="split-shot">
          ${shotImg('wanliStory', p.storyShotAlt)}
        </figure>
      </div>
    </section>
    <section class="section wrap wrap-wide" aria-labelledby="kb-h">
      <div class="split">
        <div>
          <h2 id="kb-h">${p.kbTitle}</h2>
          <p>${esc(p.kbLead)}</p>
        </div>
        <figure class="split-shot">
          ${shotImg('wanliKb', p.kbShotAlt)}
        </figure>
      </div>
    </section>
    <section class="section wrap" aria-labelledby="facts-h">
      <h2 id="facts-h">${p.factsTitle}</h2>
      ${dl(p.facts)}
      ${play ? `<div class="actions">${play}</div>` : ''}
    </section>`;
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'VideoGame',
    name: content.zh.products.wanli.name,
    alternateName: content.en.products.wanli.name,
    description: p.description,
    genre: ['Simulation', 'Interactive fiction'],
    playMode: 'SinglePlayer',
    gamePlatform: 'Web browser',
    ...(L.play ? { url: L.play.startsWith('/') ? abs(L.play) : L.play } : {}),
    publisher: { '@type': 'Organization', name: site.name, url: site.url + '/' },
    inLanguage: 'zh-CN',
  };
  return layout({ lang, key: 'wanli', slug: p.slug, title: p.title, description: p.description, body, jsonLd, ogImage: 'wanli' });
}

function contactPage(lang) {
  const t = content[lang];
  const c = t.contact;
  const body = `    <section class="intro wrap">
      <h1>${c.h1}</h1>
      <p class="lead">${c.lead}</p>
    </section>
    <section class="section wrap">
      <dl class="spec">
        <div><dt>${c.rows.email}</dt><dd><a href="mailto:${site.email}">${site.email}</a><br><span class="muted">${c.emailDesc}</span></dd></div>
        <div><dt>${c.rows.xhs}</dt><dd>${extLink(social.xiaohongshu.url, `「${social.xiaohongshu.handle}」`, t)}<br><span class="muted">${c.xhsDesc}</span></dd></div>
      </dl>
      <p class="muted">${c.note}</p>
      <p class="muted">${esc(c.privacy)} <a href="${pagePath(lang, 'privacy')}">${esc(c.privacyLink)}</a></p>
    </section>`;
  return layout({ lang, key: 'contact', slug: 'contact', title: c.title, description: c.description, body });
}


// 万历种田录 App 的隐私政策（App Store 要求填一个隐私政策网址）。游戏完全离线，不收集数据。
function privacyWanliPage(lang) {
  const zh = lang === 'zh';
  const rows = zh
    ? [
        ['我们收集什么', '什么都不收集。本游戏不需要注册或登录，不含广告，不接入任何统计、分析或第三方追踪服务，也不会把任何数据发送到我们或任何第三方的服务器。'],
        ['存档', '你的游戏进度和设置只保存在你自己的设备上（应用本地存储）。删除本游戏即会删除这些数据，也可以在游戏「菜单」里删除存档。'],
        ['网络', '游戏的全部内容都打包在应用里，玩的时候不需要联网。'],
        ['儿童', '本游戏不面向 13 岁以下儿童，也不会有意收集任何人的个人信息。'],
        ['变更', '如果本政策有变化，我们会更新本页并修改生效日期。'],
      ]
    : [
        ['What we collect', 'Nothing. The game has no accounts, no ads, and no analytics, tracking or third-party services. It does not send any data to our servers or anyone else\'s.'],
        ['Saves', 'Your progress and settings are stored only on your device (app local storage). Deleting the game deletes them; you can also delete your save from the in-game menu.'],
        ['Network', 'All content ships inside the app; the game works offline.'],
        ['Children', 'The game is not directed at children under 13 and does not knowingly collect personal information from anyone.'],
        ['Changes', 'If this policy changes, we will update this page and its effective date.'],
      ];
  const name = content[lang].products.wanli.name;
  const title = zh ? `${name} 隐私政策` : `${name} — Privacy Policy`;
  const body = `    <section class="intro wrap">
      <h1>${esc(title)}</h1>
      <p class="lead">${zh ? '生效日期：2026 年 12 月 13 日。本政策适用于《' + esc(name) + '》iOS 版和网页版。' : 'Effective December 13, 2026. Applies to the iOS and web versions of ' + esc(name) + '.'}</p>
    </section>
    <section class="section wrap">
      <dl class="spec">
${rows.map(([k, v]) => `        <div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('\n')}
        <div><dt>${zh ? '联系我们' : 'Contact'}</dt><dd><a href="mailto:${site.email}">${site.email}</a></dd></div>
      </dl>
    </section>`;
  return layout({ lang, key: 'privacyWanli', slug: 'privacy/wanli', title, description: zh ? `${name}不收集任何个人数据，存档只保存在你的设备上。` : `${name} collects no personal data; saves stay on your device.`, body, ogImage: 'wanli' });
}

// 《墟界仙踪：挂机修仙》隐私政策（App Store / TestFlight 需要一个公开的隐私政策网址）。
// 正文取自游戏仓库 public/privacy/index.html，一字不改；显示在 /privacy/ 和 /en/privacy/ 的 #ruinsoul 一节。
function ruinsoulPolicy(lang) {
  const zh = lang === 'zh';
  const rows = zh
    ? [
        ['我们收集的信息', '本游戏当前版本（v1.0）<b>不收集、不上传任何个人数据</b>。游戏完全离线运行，不需要注册、不需要登录，也没有账号体系。'],
        ['数据存储位置', '你的游戏存档（境界、装备、阵容等游戏内进度）<b>只保存在你本机设备上</b>，不会上传到任何服务器，我们（开发者）无法访问。'],
        ['广告与第三方统计', '本游戏<b>没有</b>任何第三方广告 SDK，不展示广告，不做广告归因追踪；也<b>没有</b>接入任何第三方数据分析或崩溃统计服务（Firebase Analytics、Crashlytics 均未启用）。设置页中的「数据分析与崩溃统计」开关目前只是一个本地预留配置，默认关闭；即使你手动打开它，当前版本也只会在你自己的设备上记一条调试日志，不会发生任何网络请求，也不会被我们或任何第三方收到。'],
        ['内购', '游戏内通过 Apple App Store 购买的商品只有仙玉（消耗型）和终身卡（非消耗型），由 Apple App Store 处理和收款；月卡、时装等改用仙玉在游戏内购买，不涉及额外的 App Store 收款，交易由 Apple 完成；<b>开发者收不到你的支付卡号、账单地址等任何支付信息</b>。详见 Apple 的<a href="https://www.apple.com/legal/privacy/" target="_blank" rel="noopener">隐私政策</a>。'],
        ['清除你的数据', '你可以在游戏内「设置」页点击「<b>清除本地数据</b>」，立即删除本机保存的全部游戏数据（存档、日志、本地设置），并回到全新的游戏存档。因为我们从不保存你的数据副本，清除本地数据之后，你的数据不会在任何地方留存。'],
        ['儿童隐私', '本游戏不面向 13 周岁以下儿童设计，也不会主动向任何用户（包括儿童）收集个人信息。由于游戏不收集任何个人数据，不存在儿童个人信息被收集、使用或披露的风险。'],
        ['本政策的变更', '若未来版本加入需要联网的功能（例如云存档、排行榜），我们会在相关功能上线前更新本政策，说明新增的收集项、用途和存储方式，并在应用内提示你查看最新版本。'],
      ]
    : [
        ['Information We Collect', 'The current version (v1.0) of this game <b>does not collect or upload any personal data</b>. The game runs entirely offline, requires no registration or sign-in, and has no account system.'],
        ['Where Your Data Is Stored', 'Your save data (realm, equipment, roster, and other in-game progress) is stored <b>only on your own device</b>. It is never uploaded to any server, and we (the developer) cannot access it.'],
        ['Advertising &amp; Third-Party Analytics', 'This game contains <b>no</b> third-party advertising SDK, shows no ads, and does no ad-attribution tracking. It also has <b>no</b> third-party analytics or crash-reporting service integrated — Firebase Analytics and Crashlytics are both not enabled. The "Analytics &amp; Crash Reporting" toggle in Settings is currently just a local placeholder, off by default; even if you turn it on, the current version only writes a debug log entry on your own device — it never makes any network request and is never received by us or any third party.'],
        ['In-App Purchases', 'The only items sold through the Apple App Store are the currency (consumable) and the Lifetime Card (non-consumable), which are processed and billed entirely by Apple; the monthly pass and cosmetics are bought in-game with that currency and involve no separate App Store payment; <b>the developer never receives your payment card number, billing address, or any other payment information</b>. See Apple\'s <a href="https://www.apple.com/legal/privacy/" target="_blank" rel="noopener">privacy policy</a> for details.'],
        ['Clearing Your Data', 'You can tap "<b>Clear Local Data</b>" on the in-game Settings page at any time to immediately delete all data stored on your device (save data, logs, local settings) and start a brand-new save. Because we never keep a copy of your data anywhere else, nothing of yours remains anywhere once you clear local data.'],
        ['Children\'s Privacy', 'This game is not directed at children under 13, and we do not knowingly collect personal information from any user, including children. Since the game collects no personal data at all, there is no risk of a child\'s personal information being collected, used, or disclosed.'],
        ['Changes to This Policy', 'If a future version adds features that require a network connection (such as cloud save or leaderboards), we will update this policy before those features ship, describing what new data is collected, how it is used, and where it is stored, and will prompt you in-app to review the updated policy.'],
      ];
  return `      <p>${zh ? '生效日期：2026-11-01　版本：v1.0（纯单机离线版）　适用范围：App Store 中国大陆以外全部地区' : 'Effective date: 2026-11-01. Version: v1.0 (fully offline, single-device). Scope: App Store, all regions outside mainland China.'}</p>
      <dl class="spec">
${rows.map(([k, v], i) => `        <div><dt>${i + 1}. ${k}</dt><dd>${v}</dd></div>`).join('\n')}
        <div><dt>${zh ? '8. 联系方式' : '8. Contact'}</dt><dd><a href="mailto:${site.email}">${site.email}</a></dd></div>
      </dl>`;
}

// 全站隐私政策：网站、入境卡工具、灵犀（指到它自己的说明）和两个小游戏。
// 只写代码里能核对的事实；GoatCounter 和 GitHub 的部分按它们自己公开的说明写。
function privacyPage(lang) {
  const zh = lang === 'zh';
  const t = content[lang];
  const ext = (href, label) => `<a href="${href}" target="_blank" rel="noopener">${label}</a>`;
  const goat = ext('https://www.goatcounter.com/help/privacy', zh ? 'GoatCounter 的隐私说明' : 'GoatCounter’s privacy policy');
  const github = ext('https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement', zh ? 'GitHub 的隐私声明' : 'GitHub’s privacy statement');
  const siteRows = zh
    ? [
        ['访问统计', `我们用 GoatCounter 数每个页面被看了多少次。它会收到页面地址和标题、你从哪个网页过来、屏幕宽度，以及浏览器访问网页时自带的信息（IP 地址、浏览器和系统）。按它的说明，IP 地址不会存下来，只用来推算大致的国家或地区。详见${goat}。入境卡工具和两个小游戏的页面不做访问统计。`],
        ['Cookie 和本机设置', '本站不用 cookie，也没有广告。你选的语言和外观（白天、黑夜）只记在你自己的浏览器里，清除网站数据就没了。'],
        ['网站托管', `本站放在 GitHub Pages 上。按 GitHub 的说明，出于安全考虑，它会记录访问者的 IP 地址。详见${github}。`],
        ['你写给我们的内容', '你发邮件或在小红书私信我们时，我们会看到你写的内容和你的邮箱或小红书账号，用来回复你。请不要用邮件发送护照、身份证等证件照片。想让我们删掉你发来的内容，写信告诉我们。'],
        ['新闻和外部链接', '新闻来源、小红书、App Store 等链接会打开别的网站，那边怎么处理你的信息以对方的政策为准。'],
      ]
    : [
        ['Visit statistics', `We use GoatCounter to count how often each page is viewed. It receives the page address and title, the page you came from, your screen width, and what a browser sends with any visit (IP address, browser and system). According to its policy, IP addresses are not stored and are used only to work out a rough location. See ${goat}. The arrival card tool and the two games don’t load these statistics.`],
        ['Cookies and settings', 'This site uses no cookies and shows no ads. Your choice of language and of day or night colors is kept only in your own browser, and goes away when you clear site data.'],
        ['Hosting', `The site is hosted on GitHub Pages. GitHub says it logs visitors’ IP addresses for security purposes. See ${github}.`],
        ['What you send us', 'If you email us or message us on Xiaohongshu, we see what you wrote and your email address or Xiaohongshu account, and use them to reply. Please don’t email photos of passports or ID documents. If you want us to delete what you sent, write to us.'],
        ['News and outside links', 'Links to news sources, Xiaohongshu, the App Store and others open other websites, whose own policies apply there.'],
      ];
  const toolRows = zh
    ? [
        ['护照照片和行程截图', '在你自己的手机或电脑上识别，不上传。你填的内容也不会发给我们。'],
        ['保存在本机', '只有你勾选「保存在本机」，旅客资料和上次的行程才会存下来。它们加密存在你这个浏览器里，随时可以在工具里删除；清除浏览器的网站数据也会删掉。'],
        ['离线使用', '工具会把自己的程序文件存在浏览器里，这样在机场没网也能打开。'],
        ['人工核对', '如果你选择把对照卡发给客服核对，我们会看到对照卡上的内容，包括姓名、护照号和行程。这是你主动发送的，经过你用来发送的 App（比如小红书），那边也会保存这条消息。'],
      ]
    : [
        ['Passport photos and trip screenshots', 'They are read on your own phone or computer and are not uploaded. What you type is not sent to us either.'],
        ['Saving on your device', 'Traveller details and your last trip are saved only if you tick “save on this phone” (保存在本机). They are stored encrypted in this browser, and you can delete them in the tool at any time; clearing the browser’s site data removes them too.'],
        ['Offline use', 'The tool keeps its own program files in your browser so it opens without a connection.'],
        ['Manual review', 'If you choose to send us your reference card for review, we see what is on it, including your name, passport number and trip. You send it yourself, through an app such as Xiaohongshu, which also keeps that message.'],
      ];
  const wanliName = t.products.wanli.name;
  const title = zh ? 'AgiDuet 隐私政策' : 'AgiDuet privacy policy';
  const toc = zh
    ? [['site', '这个网站'], ['arrival', '入境卡填写助手'], ['synxi', '灵犀 Synxi'], ['ruinsoul', '墟界仙踪：挂机修仙'], ['wanli', '万历种田录']]
    : [['site', 'This website'], ['arrival', 'Arrival Card Helper'], ['synxi', 'Synxi'], ['ruinsoul', 'Ruinsoul: Idle Immortal'], ['wanli', 'Wanli Farming Chronicle']];
  const sec = (id, h, inner) => `    <section class="section wrap" id="${id}" aria-labelledby="${id}-h">
      <h2 id="${id}-h">${h}</h2>
${inner}
    </section>`;
  const spec = (rows) => `      <dl class="spec">
${rows.map(([k, v]) => `        <div><dt>${k}</dt><dd>${v}</dd></div>`).join('\n')}
      </dl>`;
  const body = `    <section class="intro wrap">
      <h1>${title}</h1>
      <p class="lead">${zh ? '这一页说明 www.agiduet.com 和上面的工具、小游戏怎么处理你的信息。' : 'How www.agiduet.com and the tools and games on it handle your information.'}</p>
      <p class="muted">${zh ? '更新日期：2026 年 12 月 22 日。有变化时会更新本页和这个日期。' : 'Last updated December 22, 2026. When something changes, we update this page and this date.'} ${zh ? '有问题写信到' : 'Questions:'} <a href="mailto:${site.email}">${site.email}</a></p>
      <ul>
        ${toc.map(([id, label]) => `<li><a href="#${id}">${label}</a></li>`).join('\n        ')}
      </ul>
    </section>
${sec('site', zh ? '这个网站' : 'This website', spec(siteRows))}
${sec('arrival', zh ? '入境卡填写助手' : 'Arrival Card Helper', spec(toolRows))}
${sec('synxi', zh ? '灵犀 Synxi' : 'Synxi', `      <p>${zh ? '灵犀是单独的应用，有自己的隐私说明：' : 'Synxi is a separate app with its own privacy notice:'} ${extLink(links.lingxi.privacy, t.products.lingxi.privacyLink, t, 'text-link')}</p>`)}
${sec('ruinsoul', zh ? '《墟界仙踪：挂机修仙》隐私政策' : 'Ruinsoul: Idle Immortal privacy policy', `${ruinsoulPolicy(lang)}
      <p class="muted">${zh ? '在本站玩的网页版，存档同样只保存在你的浏览器里；换浏览器或清除网站数据会丢档。网页版不能充值。' : 'In the web version on this site, saves are likewise kept only in your browser; switching browsers or clearing site data loses them. The web version has no purchases.'}</p>`)}
${sec('wanli', zh ? `《${esc(wanliName)}》` : esc(wanliName), `      <p>${zh ? '不收集任何个人数据，存档只保存在你的设备上。' : 'Collects no personal data; saves stay on your device.'} <a href="${pagePath(lang, 'privacy/wanli')}">${zh ? '查看这个游戏的隐私政策' : 'Read this game’s privacy policy'}</a></p>`)}`;
  return layout({ lang, key: 'privacy', slug: 'privacy', title: zh ? 'AgiDuet 隐私政策：网站、入境卡填写助手和《墟界仙踪：挂机修仙》' : 'AgiDuet privacy policy: website, Arrival Card Helper and Ruinsoul: Idle Immortal', description: zh ? '本站和入境卡填写助手、小游戏怎么处理你的信息：没有 cookie，没有广告，护照照片在你自己的设备上识别，不上传。' : 'How this site, the Arrival Card Helper and the games handle your information: no cookies, no ads, and passport photos are read on your own device, not uploaded.', body });
}


// ── daily news ─────────────────────────────────────────────
// News comes from news/YYYY-MM-DD.json (validated by scripts/news-lib.mjs;
// invalid or future-dated files are skipped). Everything is rendered here at
// build time — the browser never fetches news, so the strict CSP stays as is.
const hasCJK = (s) => /[\u3400-\u9fff\uf900-\ufaff]/.test(s);
const sgtParts = (iso) => new Date(Date.parse(iso) + 8 * 3600e3).toISOString(); // YYYY-MM-DDTHH:MM…
const weekday = (lang, date) => content[lang].news.weekdays[new Date(date + 'T00:00:00Z').getUTCDay()];
const fill = (tpl, vars) => tpl.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');

function newsLink(href, label, t) {
  return `<a href="${esc(href)}" target="_blank" rel="noopener nofollow">${esc(label)}${icons.external}<span class="sr-only"> ${t.external}</span></a>`;
}

function newsSections(lang, day, headingTag = 'h2') {
  const t = content[lang];
  const itemTag = headingTag === 'h2' ? 'h3' : 'h4';
  const n = t.news;
  return SECTION_IDS.map((id) => {
    const sec = day.sections.find((x) => x.id === id);
    return `    <section class="section wrap news-section" aria-labelledby="sec-${id}">
      <${headingTag} id="sec-${id}">${esc(n.sections[id])}</${headingTag}>
      <ol class="news-list">
        ${sec.items.map((it) => {
          const title = lang === 'en' ? it.title_en : it.title;
          const summary = lang === 'en' ? it.summary_en : it.summary;
          const itemLang = hasCJK(title + summary) ? 'zh-CN' : 'en';
          const langAttr = itemLang === t.htmlLang ? '' : ` lang="${itemLang}"`;
          const pub = sgtParts(it.published_at);
          return `<li class="news-item"${langAttr}>
          <${itemTag}>${esc(title)}</${itemTag}>
          <p>${esc(summary)}</p>
          <p class="news-meta"><span${langAttr ? ` lang="${t.htmlLang}"` : ''}>${n.source}</span> ${newsLink(it.source_url, it.source_name, t)} · <time datetime="${esc(it.published_at)}">${pub.slice(5, 10)} ${pub.slice(11, 16)}</time></p>
        </li>`;
        }).join('\n        ')}
      </ol>
    </section>`;
  }).join('\n');
}

function dateLine(lang, day) {
  const n = content[lang].news;
  const up = sgtParts(day.updated_at);
  return `<p class="news-date"><time datetime="${day.date}">${esc(fill(n.dateLabel, { date: day.date, weekday: weekday(lang, day.date) }))}</time> · ${esc(fill(n.updated, { time: up.slice(11, 16) }))}</p>`;
}

// Home: tools first (hero + product cards), then today's news, then a trust strip.
function homeCardHref(lang, target) {
  if (target === 'lingxi') return links.lingxi.app;
  if (target === 'market') return links.lingxi.market;
  return pagePath(lang, target);
}

function homeCards(lang) {
  const h = content[lang].home;
  return `<ul class="cards">
        ${h.cards.map((c) => {
          const [first] = c.links;
          return `<li class="card">
          <h3><a href="${homeCardHref(lang, c.key === 'games' ? 'lab' : first[1] === 'lingxi' ? 'lab/lingxi' : first[1])}">${esc(c.name)}</a> <span class="badge">${esc(c.tag)}</span></h3>
          <p>${esc(c.text)}</p>
          <p class="card-links">${c.links.map(([label, target]) => `<a href="${homeCardHref(lang, target)}">${esc(label)}${icons.arrow}</a>`).join(' ')}</p>
        </li>`;
        }).join('\n        ')}
      </ul>`;
}

function newsHomePage(lang, days, today) {
  const t = content[lang];
  const n = t.news;
  const h = t.home;
  const latest = days[0];
  const hero = `    <section class="hero wrap">
      <h1>${esc(h.heroTitle)}</h1>
      <p class="lead">${esc(h.heroSub)}</p>
      <div class="actions">
        <a class="btn btn-primary" href="${links.lingxi.app}">${esc(h.heroPrimary)}${icons.arrow}</a>
        <a class="btn" href="${pagePath(lang, 'lab/arrival')}">${esc(h.heroSecondary)}</a>
      </div>
    </section>
    <section class="section wrap wrap-wide" aria-labelledby="cards-h">
      <h2 id="cards-h">${esc(h.cardsTitle)}</h2>
      ${homeCards(lang)}
    </section>`;
  let news;
  if (!latest) {
    news = `    <section class="section wrap news-head" id="news" tabindex="-1">
      <h2>${esc(h.newsTitle)}</h2>
      <p class="muted">${n.empty}</p>
    </section>`;
  } else {
    const stale = latest.date !== today;
    news = `    <section class="section wrap news-head" id="news" tabindex="-1" aria-labelledby="news-h">
      <h2 id="news-h">${esc(h.newsTitle)}</h2>
      ${dateLine(lang, latest)}${stale ? `
      <p class="news-stale" role="status">${esc(fill(n.stale, { date: latest.date }))}</p>` : ''}
      <p class="news-links"><a href="${pagePath(lang, 'news')}">${n.archive}${icons.arrow}</a></p>
    </section>
${newsSections(lang, latest, 'h3')}`;
  }
  const body = `${hero}
${news}
    <section class="wrap wrap-wide trust" aria-label="${lang === 'zh' ? '我们的承诺' : 'Our promises'}">
      <ul>
        ${h.trust.map((x) => `<li>${esc(x)}</li>`).join('\n        ')}
      </ul>
    </section>
    <section class="section section-end wrap">
      <p class="muted">${n.note}</p>
      <p>${contactLine(lang)}</p>
    </section>`;
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'Organization', name: site.name, url: site.url + '/', logo: abs('/logo.svg'), email: site.email, sameAs: [social.xiaohongshu.url] },
      { '@type': 'WebSite', name: site.name, url: abs(pagePath(lang)), inLanguage: t.htmlLang },
    ],
  };
  return layout({ lang, key: 'home', slug: '', title: h.title, description: h.description, body, jsonLd, ogImage: 'home' });
}

// Where "today's news" lives: the homepage, or (once the 灵犀 page is the homepage) the latest day page.
function todayNewsHref(lang, days) {
  return LINGXI_HOME_LIVE && days.length ? pagePath(lang, `news/${days[0].date}`) : pagePath(lang);
}

function newsDayPage(lang, day, days) {
  const t = content[lang];
  const n = t.news;
  const today = todayNewsHref(lang, days);
  const body = `    <section class="intro wrap news-head">
      <nav class="crumbs" aria-label="${lang === 'zh' ? '面包屑' : 'Breadcrumb'}"><ol><li><a href="${today}">${n.h1}</a></li><li><a href="${pagePath(lang, 'news')}">${n.archive}</a></li><li aria-current="page">${day.date}</li></ol></nav>
      <h1>${esc(fill(n.dayTitle, { date: day.date }).replace(/ — AgiDuet$/, ''))}</h1>
      ${dateLine(lang, day)}
    </section>
${newsSections(lang, day)}
    <section class="section section-end wrap">
      <p class="muted">${n.note}</p>
      ${today === pagePath(lang, `news/${day.date}`) ? `<p><a href="${pagePath(lang, 'news')}">${n.archive}${icons.arrow}</a></p>` : `<p><a href="${today}">${n.back}${icons.arrow}</a></p>`}
    </section>`;
  return layout({ lang, key: 'archive', slug: `news/${day.date}`, title: fill(n.dayTitle, { date: day.date }), description: fill(n.dayDescription, { date: day.date }), body, ogImage: 'news' });
}

function newsArchivePage(lang, days) {
  const t = content[lang];
  const n = t.news;
  const body = `    <section class="intro wrap">
      <h1>${n.archiveH1}</h1>
    </section>
    <section class="section wrap">
      ${days.length ? `<ul class="archive-list">
        ${days.map((d) => `<li><a href="${pagePath(lang, `news/${d.date}`)}"><time datetime="${d.date}">${d.date}</time></a> <span class="muted">${esc(weekday(lang, d.date))}</span></li>`).join('\n        ')}
      </ul>` : `<p class="muted">${n.archiveEmpty}</p>`}
      <p><a href="${todayNewsHref(lang, days)}">${n.back}${icons.arrow}</a></p>
    </section>`;
  return layout({ lang, key: 'archive', slug: 'news', title: n.archiveTitle, description: n.archiveDescription, body, ogImage: 'news' });
}

// Old URLs (before the news homepage) → static redirect pages, so nothing 404s.
// ── 灵犀推广首页（Gemini 设计：Synxi 黑白昼夜；旧版云雾朱砂留作预览）──────
// Live since 2026-12-20 at "/" and "/en/" (the owner chose to switch). Rollback in one step:
// set LINGXI_HOME_LIVE = false. "/" is then the daily-news homepage again, and this page goes
// back to the hidden noindex preview at /preview/lingxi/.
const LINGXI_HOME_LIVE = true;
const LINGXI_PREVIEW_SLUG = 'preview/lingxi';
const LINGXI_SLUG = LINGXI_HOME_LIVE ? '' : LINGXI_PREVIEW_SLUG;
// Which design "/" shows (2026-12-20): 'synxi' = Gemini 定稿「Synxi 黑白昼夜」(English name
// Synxi, black icon with white double bubble, day colors 06:00–18:00 local, night otherwise);
// 'mist' = the earlier「云雾朱砂」page. Rollback in one step: set HOME_DESIGN = 'mist'.
// Only the live design is published. Both /preview/<design>/ addresses redirect to the homepage
// (2026-12-22); the other design's source stays in src/home/ for the rollback.
const HOME_DESIGN = 'synxi';
const HOME_DESIGNS = {
  mist: { tpl: 'lingxi', css: '/assets/lingxi-home.css', script: null, og: 'lingxi', themeColor: '#F6F1E7', preview: 'preview/lingxi' },
  synxi: { tpl: 'synxi', css: '/assets/synxi-home.css', script: '/assets/synxi-theme.js', og: 'synxi', themeColor: '#FFFFFF', preview: 'preview/synxi' },
};
const LINGXI_SHOTS = {
  zh: { ink: { w: 500, h: 836 }, glow: { w: 500, h: 836 }, blocks: { w: 500, h: 830 } },
  en: { ink: { w: 500, h: 614 }, glow: { w: 500, h: 616 }, blocks: { w: 500, h: 608 } }, // top bar cropped: it showed the test account's Chinese secretary name
};
const LINGXI_THEME_NAMES = {
  zh: { ink: '墨与光', glow: '灵光', blocks: '积木' },
  en: { ink: 'Ink & Light', glow: 'Glow', blocks: 'Blocks' },
};
function lingxiShot(lang, theme, cls, lazy = true, brand = 'Lingxi') {
  const s = LINGXI_SHOTS[lang][theme];
  const alt = lang === 'zh'
    ? `灵犀网页测试版真机截图：「${LINGXI_THEME_NAMES.zh[theme]}」风格下和 AI 秘书的对话`
    : `Real screenshot of the ${brand} web test version: chatting with the AI secretary in the ${LINGXI_THEME_NAMES.en[theme]} style`;
  return `<img class="${s.cls || cls}" src="${versioned(`/assets/shots/lingxi-${lang}-${theme}.webp`)}" width="${s.w}" height="${s.h}" alt="${esc(alt)}"${lazy ? ' loading="lazy"' : ''} decoding="async">`;
}
function lingxiHomePage(lang, design = HOME_DESIGN) {
  const zh = lang === 'zh';
  const other = zh ? 'en' : 'zh';
  const d = HOME_DESIGNS[design];
  const live = LINGXI_HOME_LIVE && design === HOME_DESIGN;
  const slug = live ? '' : d.preview;
  const url = abs(pagePath(lang, slug));
  const brand = design === 'synxi' ? 'Synxi' : 'Lingxi';
  const title = zh
    ? (design === 'synxi' ? '灵犀 Synxi：每人一个懂你的 AI 秘书 | AgiDuet' : '灵犀：每人一个懂你的 AI 秘书 | AgiDuet')
    : `${brand}: an AI secretary who gets you | AgiDuet`;
  const description = zh
    ? `灵犀${design === 'synxi' ? '（英文名 Synxi）' : ''}是 AgiDuet 做的 AI 秘书。日常的事交给秘书，专业的活它帮你叫专家；还能和朋友、AI 助理一起在群里协作，逛本地 AI 生态社区。`
    : `${brand}${design === 'synxi' ? ' (say “sink-see”)' : ''} is an AI secretary by AgiDuet. It handles everyday tasks, calls in experts for specialist work, joins group chats with your friends and their AI assistants, and opens a local AI community.`;
  const tplName = `${d.tpl}-${lang}.html`;
  const vars = {
    LINK_WEB_APP: links.lingxi.app,
    LINK_COMMUNITY: links.lingxi.market,
    LINK_EXPERT_HELP: pagePath(lang, content.zh.products.lingxi.slug) + '#experts',
    LINK_APP_STORE: links.lingxi.appStore,
    LINK_ARRIVAL: links.arrival.tool,
    LINK_NEWS: pagePath(lang, 'news'),
    LINK_GAMES: pagePath(lang, 'lab') + '#games',
    LINK_PRIVACY: links.lingxi.privacy,
    LINK_TERMS: links.lingxi.terms,
    LINK_ZH: pagePath('zh', slug),
    LINK_EN: pagePath('en', slug),
    SHOT_PHONE: lingxiShot(lang, 'ink', 'lx-phone-shot', design !== 'mist', brand),
    SHOT_HERO: lingxiShot(lang, 'ink', 'lx-phone-shot', false, brand),
    SHOT_THEME_DAYNIGHT: `<img class="lx-theme-shot" src="${versioned('/assets/shots/lingxi-day-night.webp')}" width="500" height="614" alt="${zh ? '灵犀网页版 1.3 登录页真机截图：黑夜配色，英文界面' : 'Real screenshot of the Synxi 1.3 web sign-in page in the night colors'}" loading="lazy" decoding="async">`,
    SHOT_THEME_INK: lingxiShot(lang, 'ink', 'lx-theme-shot', true, brand),
    SHOT_THEME_GLOW: lingxiShot(lang, 'glow', 'lx-theme-shot', true, brand),
    SHOT_THEME_BLOCKS: lingxiShot(lang, 'blocks', 'lx-theme-shot', true, brand),
  };
  let body = readFileSync(join(root, 'src/home', tplName), 'utf8')
    .replace(/\{\{(\w+)\}\}/g, (m, k) => {
      if (!(k in vars)) throw new Error(`${tplName}: unknown placeholder ${m}`);
      return vars[k];
    });
  // Language links remember the choice, like the rest of the site.
  body = body.replace(new RegExp(`href="${vars[other === 'zh' ? 'LINK_ZH' : 'LINK_EN']}"`, 'g'),
    `href="${pagePath(other, slug)}" hreflang="${content[other].htmlLang}" data-lang="${other}"`);
  // The footer must keep the site-wide disclaimer word for word.
  if (!body.includes(content[lang].footer.note)) throw new Error(`${tplName}: footer disclaimer missing or changed`);
  const alternates = LANGS.map((l) => `<link rel="alternate" hreflang="${content[l].htmlLang}" href="${abs(pagePath(l, slug))}">`).join('\n  ')
    + `\n  <link rel="alternate" hreflang="x-default" href="${abs(pagePath('zh', slug))}">`;
  const t = content[lang];
  return `<!doctype html>
<html lang="${t.htmlLang}">
<head>
  <meta charset="utf-8">
${securityMetas}${live ? '' : '\n  <meta name="robots" content="noindex">'}
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  <link rel="canonical" href="${url}">
  ${alternates}
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="${site.name}">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="${abs(`/og/${d.og}-${lang}.png`)}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:locale" content="${t.ogLocale}">
  <meta property="og:locale:alternate" content="${content[other].ogLocale}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="theme-color" content="${d.themeColor}">${d.script ? `\n  <script src="${versioned(d.script)}"></script>` : ''}
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="icon" href="/favicon.ico" sizes="32x32">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
  <link rel="manifest" href="/site.webmanifest">
  <link rel="stylesheet" href="${versioned(d.css)}">
  <script src="/assets/site.js" defer></script>
  ${AI_GUIDE_COMMENT}
</head>
<body class="lx-body">
${body}
  ${GOATCOUNTER_SNIPPET}
</body>
</html>
`;
}

const REDIRECTS = {
  '/zh/': '/',
  '/zh/arrival/': '/lab/arrival/',
  '/zh/ruinsoul/': '/lab/ruinsoul/',
  '/zh/wanli/': '/lab/wanli/',
  '/zh/about/': '/',
  // The about page was removed (2026-12): send old links to the news homepage.
  '/about/': '/',
  '/en/about/': '/en/',
  '/zh/contact/': '/contact/',
  '/en/arrival/': '/en/lab/arrival/',
  '/en/ruinsoul/': '/en/lab/ruinsoul/',
  '/en/wanli/': '/en/lab/wanli/',
  // The 灵犀 homepage went live at "/" (2026-12-20); the old previews go there too.
  ...(LINGXI_HOME_LIVE ? Object.fromEntries(Object.entries(HOME_DESIGNS)
    .flatMap(([, d]) => [[`/${d.preview}/`, '/'], [`/en/${d.preview}/`, '/en/']])) : {}),
};

function redirectPage(from, to) {
  const lang = to.startsWith('/en/') ? 'en' : 'zh';
  const t = content[lang];
  return `<!doctype html>
<html lang="${t.htmlLang}">
<head>
  <meta charset="utf-8">
${securityMetas}
  <meta http-equiv="refresh" content="0; url=${to}">
  <meta name="robots" content="noindex">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${t.moved.title} — AgiDuet</title>
  <meta name="description" content="${t.moved.lead} ${abs(to)}">
  <link rel="canonical" href="${abs(to)}">
  <script src="${versioned('/assets/synxi-theme.js')}"></script>
  <link rel="stylesheet" href="${versioned('/assets/site.css')}">
</head>
<body>
  <main class="intro wrap">
    <h1>${t.moved.title}</h1>
    <p>${t.moved.lead} <a href="${to}">${abs(to)}</a></p>
  </main>
</body>
</html>
`;
}

function notFoundPage() {
  // Bilingual, shown by GitHub Pages for unknown paths at any depth.
  const zh = content.zh.notFound;
  const en = content.en.notFound;
  const body = `    <section class="intro wrap">
      <p class="muted mono">404</p>
      <h1>${zh.h1}<span class="sub-en" lang="en">${en.h1}</span></h1>
      <p class="lead">${zh.lead}<br><span lang="en">${en.lead}</span></p>
      <div class="actions">
        <a class="btn btn-primary" href="/">${zh.cta}</a>
        <a class="btn" href="/en/" lang="en">${en.cta}</a>
      </div>
    </section>`;
  return layout({ lang: 'zh', key: '404', slug: '', title: `${zh.title}`, description: zh.lead, body })
    .replace(/<link rel="canonical"[^>]*>\n\s*/, '')
    .replace(/<link rel="alternate"[^>]*>\n\s*/g, '')
    .replace('<meta name="viewport"', '<meta name="robots" content="noindex">\n  <meta name="viewport"');
}

// 万历种田录, self-hosted. Script and styles live in /play/wanli/game.{js,css}
// (extracted from the single-file build; Google Fonts link removed).
function playWanliPage() {
  const zh = content.zh.products.wanli;
  const url = abs('/play/wanli/');
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta http-equiv="Content-Security-Policy" content="${GAME_CSP}">
  <meta name="referrer" content="strict-origin-when-cross-origin">
  <meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
  <title>万历种田录 — 在浏览器里玩 — AgiDuet</title>
  <meta name="description" content="${esc(zh.description)}">
  <link rel="canonical" href="${url}">
  <link rel="alternate" hreflang="zh-CN" href="${url}">
  <link rel="alternate" hreflang="x-default" href="${url}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="${site.name}">
  <meta property="og:title" content="万历种田录">
  <meta property="og:description" content="${esc(zh.description)}">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="${abs('/og/wanli-zh.png')}">
  <meta name="theme-color" content="#f3ead8">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-title" content="万历种田录">
  <link rel="manifest" href="/play/wanli/manifest.webmanifest">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="icon" href="/favicon.ico" sizes="32x32">
  <link rel="apple-touch-icon" href="/play/wanli/apple-touch-icon.png">
  <link rel="stylesheet" href="/play/wanli/game.css">
  <script type="module" src="/play/wanli/game.js"></script>
  <script type="module" src="pwa.js"></script>
</head>
<body>
<div id="app"></div>
<noscript><h1>万历种田录</h1><p>这个游戏需要开启 JavaScript 才能玩。<a href="/lab/wanli/">返回游戏介绍</a></p></noscript>
</body>
</html>
`;
}

// 入境卡填写助手 /tool/arrival/：纯前端，识别在手机本地完成（Tesseract.js 放在 ocr/ 目录）。
// 它自己的 CSP：识别用 WebAssembly（'wasm-unsafe-eval'），后台识别线程和离线缓存要 worker-src 'self'，
// 相机画面和截图预览是 blob:。不加统计脚本，不连任何第三方。
const TOOL_CSP = "default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self'; connect-src 'self'; manifest-src 'self'; base-uri 'self'; form-action 'self'; object-src 'none'; upgrade-insecure-requests";
function arrivalToolPage() {
  const zh = content.zh.products.arrival;
  const url = abs(links.arrival.tool);
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta http-equiv="Content-Security-Policy" content="${TOOL_CSP}">
  <meta name="referrer" content="strict-origin-when-cross-origin">
  <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
  <title>入境卡填写助手 — AgiDuet</title>
  <meta name="description" content="${esc(zh.description)}">
  <link rel="canonical" href="${url}">
  <link rel="alternate" hreflang="zh-CN" href="${url}">
  <link rel="alternate" hreflang="x-default" href="${url}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="${site.name}">
  <meta property="og:title" content="入境卡填写助手">
  <meta property="og:description" content="${esc(zh.description)}">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="${abs('/og/arrival-zh.png')}">
  <meta name="theme-color" content="#070B18">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-title" content="入境卡">
  <link rel="manifest" href="manifest.webmanifest">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
  <link rel="stylesheet" href="app.css">
  <script type="module" src="app.js"></script>
</head>
<body>
<header class="top"><a class="home" href="/lab/arrival/">← AgiDuet</a><h1 id="title">入境卡填写助手</h1><button class="ghost sm" id="clear" type="button">清除</button></header>
<div class="prog" id="prog"><i></i><i></i><i></i><i></i><i></i></div>
<p class="stepname" id="stepname"></p>
<main id="app"><noscript><h2>入境卡填写助手</h2><p>这个工具需要开启 JavaScript。<a href="/lab/arrival/">返回介绍页</a></p></noscript></main>
<div class="foot"><div class="in"><button class="ghost" id="back" type="button">← 上一步</button><button id="next" type="button">下一步 →</button></div></div>
<input type="file" id="fPass" accept="image/*" aria-label="选择护照照片">
<input type="file" id="fTicket" accept="image/*" aria-label="选择机票截图">
<input type="file" id="fHotel" accept="image/*" aria-label="选择酒店截图">
<div id="toast" class="toast" role="status" hidden></div>
<div id="modal" class="modal" hidden><div class="in">
  <p><b>对照卡图片</b>　苹果手机：按住图片 → 存储到照片。</p>
  <img id="cardImg" alt="对照卡图片">
  <div class="row"><a id="dlLink" class="btn" href="#">下载图片</a><button id="shareBtn" type="button" hidden>发送给别人</button><button id="closeModal" class="ghost" type="button">关闭</button></div>
</div></div>
</body>
</html>
`;
}

// 墟界仙踪：挂机修仙, self-hosted. Built from the game's private source repo
// (`npm run build:web`); game.js/game.css are committed as-is, config + art are decoded
// from assets/bin/ruinsoul/*.b64 at build time (see scripts/decode-assets.mjs).
function playRuinsoulPage() {
  const zh = content.zh.products.ruinsoul;
  const url = abs('/play/ruinsoul/');
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta http-equiv="Content-Security-Policy" content="${GAME_CSP}">
  <meta name="referrer" content="strict-origin-when-cross-origin">
  <meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
  <title>墟界仙踪：挂机修仙 — 在浏览器里玩 — AgiDuet</title>
  <meta name="description" content="${esc(zh.description)}">
  <link rel="canonical" href="${url}">
  <link rel="alternate" hreflang="zh-CN" href="${url}">
  <link rel="alternate" hreflang="x-default" href="${url}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="${site.name}">
  <meta property="og:title" content="墟界仙踪：挂机修仙">
  <meta property="og:description" content="${esc(zh.description)}">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="${abs('/og/ruinsoul-zh.png')}">
  <meta name="theme-color" content="#14131a">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-title" content="墟界仙踪">
  <link rel="manifest" href="/play/ruinsoul/manifest.webmanifest">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="icon" href="/favicon.ico" sizes="32x32">
  <link rel="apple-touch-icon" href="/play/ruinsoul/apple-touch-icon.png">
  <link rel="stylesheet" href="/play/ruinsoul/assets/game.css">
  <script type="module" src="/play/ruinsoul/assets/game.js"></script>
  <script type="module" src="pwa.js"></script>
</head>
<body>
<div id="app"><div class="loading">载入中……</div></div>
<noscript><h1>墟界仙踪：挂机修仙</h1><p>这个游戏需要开启 JavaScript 才能玩。<a href="/lab/ruinsoul/">返回游戏介绍</a></p></noscript>
</body>
</html>
`;
}

let NEWS_DAYS = [];

function sitemap() {
  const urls = [];
  for (const lang of LANGS) {
    for (const p of PAGES) {
      const alts = LANGS.map((l) => `    <xhtml:link rel="alternate" hreflang="${content[l].htmlLang}" href="${abs(pagePath(l, p.slug))}"/>`).join('\n');
      urls.push(`  <url>
    <loc>${abs(pagePath(lang, p.slug))}</loc>
    <lastmod>${BUILD_DATE}</lastmod>
${alts}
    <xhtml:link rel="alternate" hreflang="x-default" href="${abs(pagePath('zh', p.slug))}"/>
  </url>`);
    }
  }
  const pair = (slug) => LANGS.map((l) => `    <xhtml:link rel="alternate" hreflang="${content[l].htmlLang}" href="${abs(pagePath(l, slug))}"/>`).join('\n');
  // A past news day doesn't change after it's published: its lastmod is its own
  // updated_at (SGT date), not today's build date.
  const newsLastmod = { news: NEWS_DAYS[0] ? sgtParts(NEWS_DAYS[0].updated_at).slice(0, 10) : BUILD_DATE };
  for (const d of NEWS_DAYS) newsLastmod[`news/${d.date}`] = sgtParts(d.updated_at).slice(0, 10);
  for (const slug of ['news', ...NEWS_DAYS.map((d) => `news/${d.date}`)]) {
    for (const lang of LANGS) {
      urls.push(`  <url>
    <loc>${abs(pagePath(lang, slug))}</loc>
    <lastmod>${newsLastmod[slug]}</lastmod>
${pair(slug)}
    <xhtml:link rel="alternate" hreflang="x-default" href="${abs(pagePath('zh', slug))}"/>
  </url>`);
    }
  }
  for (const game of ['/play/wanli/', '/play/ruinsoul/', links.arrival.tool]) {
    urls.push(`  <url>
    <loc>${abs(game)}</loc>
    <lastmod>${BUILD_DATE}</lastmod>
  </url>`);
  }
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls.join('\n')}
</urlset>
`;
}

// ── write ──────────────────────────────────────────────────
// 离线缓存的版本号 = 工具页面和脚本内容的哈希；内容一变，手机上的缓存就会更新。
async function stampToolWorker() {
  const dir = join(out, 'tool', 'arrival');
  const names = (await readdir(dir)).filter((f) => /\.(js|css|html|webmanifest)$/.test(f) && f !== 'sw.js').sort();
  const h = createHash('sha256');
  for (const f of names) h.update(f).update(await readFile(join(dir, f)));
  const sw = join(dir, 'sw.js');
  await writeFile(sw, (await readFile(sw, 'utf8')).replace('__BUILD__', h.digest('hex').slice(0, 12)));
}

// 两个游戏的「添加到主屏幕」和离线打开。
// 每个游戏有自己的 manifest.webmanifest 和 sw.js（作用范围只在自己的目录）。
// 页面和脚本在安装时整体缓存，版本号 = 这些文件内容的哈希；墟界仙踪的图片（约 35 MB）
// 不预先下载，用到哪张存哪张，图片内容一变就换一个缓存。
// 新版本不抢着接管：等这个游戏的页面都关掉后再换，免得玩到一半脚本和配置对不上。
const GAMES = {
  wanli: {
    name: '万历种田录', short: '万历种田录', color: '#f3ead8',
    description: '明朝万历年间的种田经营游戏，在浏览器里玩，存档保存在本机。',
    shell: (files) => files.filter((f) => !f.startsWith('icon-') && f !== 'sw.js'),
  },
  ruinsoul: {
    name: '墟界仙踪：挂机修仙', short: '墟界仙踪', color: '#14131a',
    description: '挂机修仙小游戏，在浏览器里玩，存档保存在本机。',
    shell: (files) => files.filter((f) => (!f.startsWith('art/') || f === 'art/manifest.json') && f !== 'sw.js' && !f.startsWith('icon-')),
    lazy: 'art/',
  },
};

async function listFiles(dir, base = '') {
  const out2 = [];
  for (const e of await readdir(join(dir, base), { withFileTypes: true })) {
    const rel = base ? `${base}/${e.name}` : e.name;
    if (e.isDirectory()) out2.push(...await listFiles(dir, rel));
    else out2.push(rel);
  }
  return out2.sort();
}

async function hashFiles(dir, files) {
  const h = createHash('sha256');
  for (const f of files) h.update(f).update(await readFile(join(dir, f)));
  return h.digest('hex').slice(0, 12);
}

// 放在每个游戏自己的目录里，这样它也在离线缓存的范围内。
const PWA_JS = `// 离线缓存：打开过一次以后，没网也能打开（存档本来就在本机浏览器里）。由 scripts/build.mjs 生成。
if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register(new URL('sw.js', location.href)).catch(() => { /* 不能离线也照样能玩 */ });
}
`;

function gameManifest(key, g) {
  return `${JSON.stringify({
    name: `${g.name} · AgiDuet`,
    short_name: g.short,
    description: g.description,
    lang: 'zh-CN',
    start_url: './',
    scope: './',
    display: 'standalone',
    background_color: g.color,
    theme_color: g.color,
    icons: [
      { src: `/play/${key}/icon-512.png`, sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: `/play/${key}/apple-touch-icon.png`, sizes: '180x180', type: 'image/png' },
    ],
  }, null, 2)}\n`;
}

function gameWorker(key, shellFiles, version, lazy, lazyVersion) {
  const files = ['./', ...shellFiles.filter((f) => f !== 'index.html')];
  return `// ${GAMES[key].name}：离线缓存（由 scripts/build.mjs 生成，不要手改）。
const SHELL = '${key}-shell-${version}';
const LAZY = ${lazy ? `'${key}-art-${lazyVersion}'` : 'null'};
const LAZY_PREFIX = ${lazy ? `'${lazy}'` : 'null'};
const FILES = ${JSON.stringify(files)};

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(FILES)));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys
    .filter((k) => k.startsWith('${key}-') && k !== SHELL && k !== LAZY)
    .map((k) => caches.delete(k)))));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const scope = new URL(self.registration.scope);
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  const rel = url.pathname.slice(scope.pathname.length);
  // 页面：先联网拿最新的，没网用缓存。
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).catch(() => caches.match('./', { cacheName: SHELL })));
    return;
  }
  // 图片：用到时才下载，存起来下次直接用。
  if (LAZY && rel.startsWith(LAZY_PREFIX) && rel !== LAZY_PREFIX + 'manifest.json') {
    e.respondWith(caches.open(LAZY).then(async (c) => {
      const hit = await c.match(req, { ignoreSearch: true });
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) c.put(req, res.clone());
      return res;
    }));
    return;
  }
  // 脚本、样式、配置：用这个版本缓存好的，缓存里没有再联网。
  e.respondWith(caches.match(req, { cacheName: SHELL, ignoreSearch: true }).then((hit) => hit || fetch(req)));
});
`;
}

async function writeGameOffline() {
  for (const [key, g] of Object.entries(GAMES)) {
    const dir = join(out, 'play', key);
    await writeFile(join(dir, 'manifest.webmanifest'), gameManifest(key, g));
    await writeFile(join(dir, 'pwa.js'), PWA_JS);
    const all = await listFiles(dir);
    const shell = g.shell(all);
    const version = await hashFiles(dir, shell);
    const lazyVersion = g.lazy ? await hashFiles(dir, all.filter((f) => f.startsWith(g.lazy))) : '';
    await writeFile(join(dir, 'sw.js'), gameWorker(key, shell, version, g.lazy, lazyVersion));
  }
}

async function write(rel, data) {
  const file = join(out, rel);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, data);
}

const builders = { lab: labPage, lingxi: lingxiPage, arrival: arrivalPage, ruinsoul: ruinsoulPage, wanli: wanliPage, contact: contactPage, privacy: privacyPage, privacyWanli: privacyWanliPage };

async function main() {
  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });

  // static assets (CSS, JS, icons, OG images, _headers …)
  await cp(join(root, 'public'), out, { recursive: true });

  // GitHub Pages: custom domain + skip Jekyll so _headers / dotfiles are served as-is
  await writeFile(join(out, 'CNAME'), `${new URL(site.url).host}\n`);
  await writeFile(join(out, '.nojekyll'), '');

  const today = todaySGT();
  // NEWS_DIR is for local previews only (e.g. rendering news/example.json); CI never sets it.
  const { days, skipped } = await loadNews(process.env.NEWS_DIR || join(root, 'news'), today);
  NEWS_DAYS = days;
  for (const s of skipped) console.warn(`⚠ news/${s.name} skipped:\n    ${s.errors.slice(0, 10).join('\n    ')}${s.errors.length > 10 ? `\n    … ${s.errors.length - 10} more` : ''}`);
  console.log(`  news: ${days.length} valid day(s), latest ${days[0]?.date ?? 'none'}, today (SGT) ${today}`);

  await write('404.html', notFoundPage());
  await write('play/wanli/index.html', playWanliPage());
  await write('play/ruinsoul/index.html', playRuinsoulPage());
  await write('tool/arrival/index.html', arrivalToolPage());
  await stampToolWorker();
  await writeGameOffline();
  for (const lang of LANGS) {
    for (const p of PAGES) {
      const html = p.key === 'home' ? (LINGXI_HOME_LIVE ? lingxiHomePage(lang) : newsHomePage(lang, days, today)) : builders[p.key](lang);
      await write(fileFor(pagePath(lang, p.slug)), html);
    }
    await write(fileFor(pagePath(lang, 'news')), newsArchivePage(lang, days));
    for (const d of days) await write(fileFor(pagePath(lang, `news/${d.date}`)), newsDayPage(lang, d, days));
    if (!LINGXI_HOME_LIVE) await write(fileFor(pagePath(lang, LINGXI_PREVIEW_SLUG)), lingxiHomePage(lang));
  }
  for (const [from, to] of Object.entries(REDIRECTS)) await write(fileFor(from), redirectPage(from, to));
  await write('favicon.svg', faviconSvg);
  await write('logo.svg', logoFullSvg);
  await write('sitemap.xml', sitemap());
  await write('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${abs('/sitemap.xml')}\n`);

  // summary
  let count = 0;
  const walk = async (d) => { for (const f of await readdir(d)) { const p = join(d, f); (await stat(p)).isDirectory() ? await walk(p) : count++; } };
  await walk(out);
  console.log(`✓ Built ${LANGS.length * (PAGES.length + 1 + days.length)} pages + ${Object.keys(REDIRECTS).length} redirects (+ 404, games) → dist/  (${count} files)`);
}

main().catch((e) => { console.error(e); process.exit(1); });
