// Zero-dependency static site generator for agiduet.com.
// Usage: node scripts/build.mjs   →   writes the site to ./dist
import { mkdir, rm, writeFile, cp, readdir, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { site, social, products as links } from '../src/config.mjs';
import { content } from '../src/content.mjs';
import { logoMark, faviconSvg, logoFullSvg, art, icons } from '../src/art.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'dist');
const LANGS = ['zh', 'en'];
const PRODUCT_KEYS = ['arrival', 'lingxu', 'wanli'];
const BUILD_DATE = new Date().toISOString().slice(0, 10);

// ── helpers ────────────────────────────────────────────────
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const pagePath = (lang, slug = '') => `/${lang}/${slug ? slug + '/' : ''}`;
const abs = (p) => site.url + p;

function extLink(href, label, t, cls = '', icon = icons.external) {
  return `<a class="${cls}" href="${esc(href)}" target="_blank" rel="noopener">${label}${icon}<span class="sr-only"> ${t.external}</span></a>`;
}

// Page registry: key → slug
const PAGES = [
  { key: 'home', slug: '' },
  ...PRODUCT_KEYS.map((k) => ({ key: k, slug: content.zh.products[k].slug })),
  { key: 'about', slug: 'about' },
  { key: 'contact', slug: 'contact' },
];

// ── layout ─────────────────────────────────────────────────
function layout({ lang, key, slug, title, description, body, ogImage, jsonLd, theme = '' }) {
  const t = content[lang];
  const other = lang === 'zh' ? 'en' : 'zh';
  const url = abs(pagePath(lang, slug));
  const og = abs(`/og/${ogImage || 'home'}-${lang}.png`);

  const navItems = [
    ...PRODUCT_KEYS.map((k) => ({ key: k, href: pagePath(lang, t.products[k].slug), label: t.products[k].short })),
    { key: 'about', href: pagePath(lang, 'about'), label: t.nav.about },
    { key: 'contact', href: pagePath(lang, 'contact'), label: t.nav.contact },
  ];

  const nav = navItems
    .map((n) => `<li><a href="${n.href}"${n.key === key ? ' aria-current="page"' : ''}>${esc(n.label)}</a></li>`)
    .join('');

  const alternates = LANGS.map(
    (l) => `<link rel="alternate" hreflang="${content[l].htmlLang}" href="${abs(pagePath(l, slug))}">`
  ).join('\n  ') + `\n  <link rel="alternate" hreflang="x-default" href="${abs(pagePath('zh', slug))}">`;

  return `<!doctype html>
<html lang="${t.htmlLang}">
<head>
  <meta charset="utf-8">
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
  <meta name="theme-color" content="#faf7f2" media="(prefers-color-scheme: light)">
  <meta name="theme-color" content="#11181e" media="(prefers-color-scheme: dark)">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="icon" href="/favicon.ico" sizes="32x32">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
  <link rel="manifest" href="/site.webmanifest">
  <link rel="stylesheet" href="/assets/site.css">
  <script src="/assets/site.js" defer></script>${jsonLd ? `\n  <script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>` : ''}
</head>
<body class="${theme}">
  <a class="skip" href="#main">${t.skip}</a>
  <header class="site-header">
    <div class="wrap header-inner">
      <a class="brand" href="${pagePath(lang)}" aria-label="AgiDuet ${t.nav.home}">${logoMark(32)}<span class="brand-name">Agi<span>Duet</span></span></a>
      <nav class="site-nav" aria-label="${lang === 'zh' ? '主导航' : 'Main'}"><ul>${nav}</ul></nav>
      <a class="lang-switch" href="${pagePath(other, slug)}" hreflang="${content[other].htmlLang}" lang="${content[other].htmlLang}" data-lang="${other}" aria-label="${t.switchAria}">${icons.globe}<span>${t.switchLabel}</span></a>
    </div>
  </header>
  <main id="main" tabindex="-1">
${body}
  </main>
  <footer class="site-footer">
    <div class="wrap footer-grid">
      <div class="footer-brand">
        <a class="brand" href="${pagePath(lang)}">${logoMark(28)}<span class="brand-name">Agi<span>Duet</span></span></a>
        <p>${t.tagline}</p>
      </div>
      <div>
        <h2 class="footer-h">${t.footer.products}</h2>
        <ul class="footer-list">${PRODUCT_KEYS.map((k) => `<li><a href="${pagePath(lang, t.products[k].slug)}">${esc(t.products[k].name)}</a></li>`).join('')}</ul>
      </div>
      <div>
        <h2 class="footer-h">${t.footer.company}</h2>
        <ul class="footer-list">
          <li><a href="${pagePath(lang, 'about')}">${t.nav.about}</a></li>
          <li><a href="${pagePath(lang, 'contact')}">${t.nav.contact}</a></li>
          <li><a href="mailto:${site.email}">${site.email}</a></li>
          <li><a href="${pagePath(other, slug)}" hreflang="${content[other].htmlLang}" lang="${content[other].htmlLang}" data-lang="${other}">${content[other].langName}</a></li>
        </ul>
      </div>
    </div>
    <div class="wrap footer-bottom">
      <p>${t.footer.note}</p>
      <p>© ${new Date().getFullYear()} AgiDuet. ${t.footer.rights}</p>
    </div>
  </footer>
</body>
</html>
`;
}

// ── sections ───────────────────────────────────────────────
function productCard(lang, k) {
  const t = content[lang];
  const p = t.products[k];
  return `<li class="card card--${k}">
        <div class="card-art">${art[k]}</div>
        <div class="card-body">
          <p class="tag">${esc(p.tag)}</p>
          <h3><a class="card-link" href="${pagePath(lang, p.slug)}">${esc(p.name)}</a></h3>
          <p>${esc(p.card)}</p>
          <span class="card-more" aria-hidden="true">${t.learnMore}${icons.arrow}</span>
        </div>
      </li>`;
}

function homePage(lang) {
  const t = content[lang];
  const h = t.home;
  const body = `    <section class="hero">
      <div class="hero-deco" aria-hidden="true"><span class="ring ring-a"></span><span class="ring ring-b"></span></div>
      <div class="wrap hero-inner">
        <p class="eyebrow">${h.eyebrow}</p>
        <h1 class="display">${h.h1[0]}<br><span class="accent">${h.h1[1]}</span></h1>
        <p class="lead">${h.lead}</p>
        <div class="actions">
          <a class="btn btn-primary" href="#products">${h.ctaPrimary}${icons.arrow}</a>
          <a class="btn btn-ghost" href="${pagePath(lang, 'about')}">${h.ctaSecondary}</a>
        </div>
      </div>
    </section>
    <section class="section" id="products" aria-labelledby="products-h" tabindex="-1">
      <div class="wrap">
        <div class="section-head">
          <h2 id="products-h">${h.productsTitle}</h2>
          <p>${h.productsLead}</p>
        </div>
        <ul class="cards">
      ${PRODUCT_KEYS.map((k) => productCard(lang, k)).join('\n      ')}
        </ul>
      </div>
    </section>
    <section class="section section-alt" aria-labelledby="values-h">
      <div class="wrap">
        <h2 id="values-h" class="section-title">${h.valuesTitle}</h2>
        <ul class="values">
          ${h.values.map((v, i) => `<li><span class="num" aria-hidden="true">0${i + 1}</span><h3>${v.t}</h3><p>${v.d}</p></li>`).join('\n          ')}
        </ul>
      </div>
    </section>
    <section class="section">
      <div class="wrap">
        <div class="cta-band">
          <div>
            <h2>${h.contactTitle}</h2>
            <p>${h.contactLead}</p>
          </div>
          <a class="btn btn-light" href="${pagePath(lang, 'contact')}">${h.contactCta}${icons.arrow}</a>
        </div>
      </div>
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

function productHero(lang, k, inner) {
  return `    <section class="p-hero p-hero--${k}">
      <div class="wrap p-hero-grid">
        <div class="p-hero-text">
${inner}
        </div>
        <div class="p-hero-art">${art[k]}</div>
      </div>
    </section>`;
}

function breadcrumb(lang, name) {
  const t = content[lang];
  return `<nav class="crumbs" aria-label="${lang === 'zh' ? '面包屑' : 'Breadcrumb'}"><ol><li><a href="${pagePath(lang)}">${t.nav.home}</a></li><li><a href="${pagePath(lang)}#products">${t.nav.products}</a></li><li aria-current="page">${esc(name)}</li></ol></nav>`;
}

function arrivalPage(lang) {
  const t = content[lang];
  const p = t.products.arrival;
  const L = links.arrival;
  const btns = [
    L.order && extLink(L.order, p.ctaPrimary, t, 'btn btn-primary'),
    L.tool && extLink(L.tool, p.ctaSecondary, t, 'btn btn-ghost'),
    L.xiaohongshu && extLink(L.xiaohongshu, p.ctaXhs, t, 'btn btn-ghost'),
  ].filter(Boolean).join('\n            ');

  const body = `${productHero(lang, 'arrival', `          ${breadcrumb(lang, p.name)}
          <p class="tag">${esc(p.tag)}</p>
          <h1>${esc(p.h1)}</h1>
          <p class="lead">${esc(p.lead)}</p>
          <div class="actions">
            ${btns}
          </div>`)}
    <section class="section-notice" aria-labelledby="notice-h">
      <div class="wrap">
        <div class="notice" role="note">
          <h2 id="notice-h">${icons.info}${p.noticeTitle}</h2>
          <ul>${p.notice.map((n) => `<li>${n}</li>`).join('')}</ul>
        </div>
      </div>
    </section>
    <section class="section">
      <div class="wrap two-col">
        ${p.sections.map((s) => `<div class="panel">
          <h2>${esc(s.h)}</h2>
          <p>${esc(s.p)}</p>
          <dl class="kv">${s.list.map((i) => `<div><dt>${esc(i.k)}</dt><dd>${esc(i.v)}</dd></div>`).join('')}</dl>
        </div>`).join('\n        ')}
      </div>
    </section>
    <section class="section section-alt" aria-labelledby="steps-h">
      <div class="wrap">
        <h2 id="steps-h" class="section-title">${p.stepsTitle}</h2>
        <ol class="steps">
          ${p.steps.map((s) => `<li><h3>${esc(s.t)}</h3><p>${esc(s.d)}</p></li>`).join('\n          ')}
        </ol>
      </div>
    </section>
    <section class="section" aria-labelledby="faq-h">
      <div class="wrap narrow">
        <h2 id="faq-h" class="section-title">${p.faqTitle}</h2>
        <div class="faq">
          ${p.faq.map((f) => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join('\n          ')}
        </div>
      </div>
    </section>`;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    inLanguage: t.htmlLang,
    mainEntity: p.faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
  };
  return layout({ lang, key: 'arrival', slug: p.slug, title: p.title, description: p.description, body, jsonLd, ogImage: 'arrival', theme: 'theme-arrival' });
}

function lingxuPage(lang) {
  const t = content[lang];
  const p = t.products.lingxu;
  const L = links.lingxu;
  const store = (key) =>
    L[key]
      ? extLink(L[key], p.stores[key], t, 'store-badge')
      : `<span class="store-badge is-soon" aria-disabled="true">${p.stores[key]}<small>${t.comingSoon}</small></span>`;

  const body = `${productHero(lang, 'lingxu', `          ${breadcrumb(lang, p.name)}
          <p class="tag">${esc(p.tag)}</p>
          <h1 class="title-cn">${esc(p.h1)}</h1>
          <p class="sub">${esc(p.sub)}</p>
          <p class="lead">${esc(p.lead)}</p>
          <div class="stores" aria-label="${p.storeTitle}">
            ${store('appStore')}
            ${store('googlePlay')}
          </div>
          <p class="fineprint">${esc(p.storeNote)} · ${esc(p.nameNote)}</p>`)}
    <section class="section" aria-labelledby="feat-h">
      <div class="wrap">
        <h2 id="feat-h" class="section-title">${p.featuresTitle}</h2>
        <ul class="features">
          ${p.features.map((f) => `<li><h3>${esc(f.t)}</h3><p>${esc(f.d)}</p></li>`).join('\n          ')}
        </ul>
      </div>
    </section>
    <section class="section section-alt">
      <div class="wrap narrow center">
        <h2 class="section-title">${p.launchTitle}</h2>
        <p class="lead">${esc(p.launch)}</p>
      </div>
    </section>`;
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'VideoGame',
    name: lang === 'zh' ? p.h1 : p.name,
    alternateName: lang === 'zh' ? content.en.products.lingxu.name : content.zh.products.lingxu.name,
    description: p.description,
    genre: ['Idle', 'RPG', 'Xianxia'],
    playMode: 'SinglePlayer',
    publisher: { '@type': 'Organization', name: site.name, url: site.url + '/' },
    inLanguage: t.htmlLang,
  };
  return layout({ lang, key: 'lingxu', slug: p.slug, title: p.title, description: p.description, body, jsonLd, ogImage: 'lingxu', theme: 'theme-lingxu' });
}

function wanliPage(lang) {
  const t = content[lang];
  const p = t.products.wanli;
  const L = links.wanli;
  const play = L.play
    ? extLink(L.play, p.ctaPrimary, t, 'btn btn-primary', icons.play)
    : `<span class="btn is-soon" aria-disabled="true">${t.comingSoon}</span>`;

  const body = `${productHero(lang, 'wanli', `          ${breadcrumb(lang, p.name)}
          <p class="tag">${esc(p.tag)}</p>
          <h1 class="title-cn">${esc(p.h1)}</h1>
          <p class="sub">${esc(p.sub)}</p>
          <p class="lead">${esc(p.lead)}</p>
          <div class="actions">
            ${play}
          </div>
          <p class="fineprint">${esc(p.playNote)}</p>`)}
    <section class="section" aria-labelledby="kb-h">
      <div class="wrap narrow center">
        <h2 id="kb-h" class="section-title">${p.kbTitle}</h2>
        <p>${esc(p.kbLead)}</p>
        <ul class="chips">${p.kb.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
      </div>
    </section>
    <section class="section section-alt" aria-labelledby="paths-h">
      <div class="wrap">
        <h2 id="paths-h" class="section-title">${p.pathsTitle}</h2>
        <ul class="features">
          ${p.paths.map((f) => `<li><h3>${esc(f.t)}</h3><p>${esc(f.d)}</p></li>`).join('\n          ')}
        </ul>
      </div>
    </section>
    <section class="section" aria-labelledby="play-h">
      <div class="wrap">
        <h2 id="play-h" class="section-title">${p.featuresTitle}</h2>
        <ul class="features features-3">
          ${p.features.map((f) => `<li><h3>${esc(f.t)}</h3><p>${esc(f.d)}</p></li>`).join('\n          ')}
        </ul>
        ${L.play ? `<div class="actions center-actions">${play}</div>` : ''}
      </div>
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
    ...(L.play ? { url: L.play } : {}),
    publisher: { '@type': 'Organization', name: site.name, url: site.url + '/' },
    inLanguage: 'zh-CN',
  };
  return layout({ lang, key: 'wanli', slug: p.slug, title: p.title, description: p.description, body, jsonLd, ogImage: 'wanli', theme: 'theme-wanli' });
}

function aboutPage(lang) {
  const t = content[lang];
  const a = t.about;
  const body = `    <section class="page-hero">
      <div class="wrap narrow">
        <h1>${a.h1}</h1>
        <p class="lead">${a.lead}</p>
      </div>
    </section>
    <section class="section section-tight">
      <div class="wrap narrow prose">
        ${a.blocks.map((b) => `<h2>${b.h}</h2>\n        <p>${b.p}</p>`).join('\n        ')}
      </div>
    </section>
    <section class="section section-alt">
      <div class="wrap">
        <h2 class="section-title">${t.home.productsTitle}</h2>
        <ul class="cards">
      ${PRODUCT_KEYS.map((k) => productCard(lang, k)).join('\n      ')}
        </ul>
      </div>
    </section>`;
  return layout({ lang, key: 'about', slug: 'about', title: a.title, description: a.description, body });
}

function contactPage(lang) {
  const t = content[lang];
  const c = t.contact;
  const body = `    <section class="page-hero">
      <div class="wrap narrow">
        <h1>${c.h1}</h1>
        <p class="lead">${c.lead}</p>
      </div>
    </section>
    <section class="section section-tight">
      <div class="wrap narrow">
        <ul class="contact-grid">
          <li class="contact-card">
            <span class="contact-icon">${icons.mail}</span>
            <h2>${c.emailTitle}</h2>
            <p>${c.emailDesc}</p>
            <a class="contact-link" href="mailto:${site.email}">${site.email}</a>
          </li>
          <li class="contact-card">
            <span class="contact-icon">${icons.chat}</span>
            <h2>${c.xhsTitle}</h2>
            <p>${c.xhsDesc}</p>
            ${extLink(social.xiaohongshu.url, `「${social.xiaohongshu.handle}」`, t, 'contact-link')}
          </li>
        </ul>
        <p class="fineprint center">${c.note}</p>
      </div>
    </section>`;
  return layout({ lang, key: 'contact', slug: 'contact', title: c.title, description: c.description, body });
}

// Root: language negotiation (browser language → /en/ or /zh/, Chinese fallback).
function rootPage() {
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>AgiDuet</title>
  <meta name="description" content="${esc(content.zh.home.description)}">
  <link rel="canonical" href="${abs('/zh/')}">
  <link rel="alternate" hreflang="zh-CN" href="${abs('/zh/')}">
  <link rel="alternate" hreflang="en" href="${abs('/en/')}">
  <link rel="alternate" hreflang="x-default" href="${abs('/zh/')}">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <script>
    (function () {
      var lang = 'zh';
      try {
        var saved = localStorage.getItem('agiduet-lang');
        if (saved === 'zh' || saved === 'en') { lang = saved; }
        else {
          var list = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || ''];
          for (var i = 0; i < list.length; i++) {
            var l = String(list[i]).toLowerCase();
            if (l.indexOf('zh') === 0) { lang = 'zh'; break; }
            if (l.indexOf('en') === 0) { lang = 'en'; break; }
          }
        }
      } catch (e) {}
      location.replace('/' + lang + '/' + location.hash);
    })();
  </script>
  <noscript><meta http-equiv="refresh" content="0; url=/zh/"></noscript>
  <style>body{font:16px/1.6 system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;background:#faf7f2;color:#17222b}a{color:#0b7a6b}</style>
</head>
<body>
  <p><a href="/zh/" lang="zh-CN">中文</a> · <a href="/en/" lang="en">English</a></p>
</body>
</html>
`;
}

function notFoundPage() {
  // Bilingual, shown by Cloudflare Pages for unknown paths at any depth.
  const zh = content.zh.notFound;
  const en = content.en.notFound;
  const body = `    <section class="page-hero not-found">
      <div class="wrap narrow center">
        <p class="big404" aria-hidden="true">404</p>
        <h1>${zh.h1}<span class="sub-en" lang="en">${en.h1}</span></h1>
        <p class="lead">${zh.lead}<br><span lang="en">${en.lead}</span></p>
        <div class="actions center-actions">
          <a class="btn btn-primary" href="/zh/">${zh.cta}</a>
          <a class="btn btn-ghost" href="/en/" lang="en">${en.cta}</a>
        </div>
      </div>
    </section>`;
  return layout({ lang: 'zh', key: '404', slug: '', title: `${zh.title}`, description: zh.lead, body })
    .replace(/<link rel="canonical"[^>]*>\n\s*/, '')
    .replace(/<link rel="alternate"[^>]*>\n\s*/g, '')
    .replace('<meta name="viewport"', '<meta name="robots" content="noindex">\n  <meta name="viewport"');
}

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
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls.join('\n')}
</urlset>
`;
}

// ── write ──────────────────────────────────────────────────
async function write(rel, data) {
  const file = join(out, rel);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, data);
}

const builders = { home: homePage, arrival: arrivalPage, lingxu: lingxuPage, wanli: wanliPage, about: aboutPage, contact: contactPage };

async function main() {
  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });

  // static assets (CSS, JS, icons, OG images, _headers …)
  await cp(join(root, 'public'), out, { recursive: true });

  await write('index.html', rootPage());
  await write('404.html', notFoundPage());
  for (const lang of LANGS) {
    for (const p of PAGES) {
      await write(join(lang, p.slug, 'index.html'), builders[p.key](lang));
    }
  }
  await write('favicon.svg', faviconSvg);
  await write('logo.svg', logoFullSvg);
  await write('sitemap.xml', sitemap());
  await write('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${abs('/sitemap.xml')}\n`);

  // summary
  let count = 0;
  const walk = async (d) => { for (const f of await readdir(d)) { const p = join(d, f); (await stat(p)).isDirectory() ? await walk(p) : count++; } };
  await walk(out);
  console.log(`✓ Built ${LANGS.length * PAGES.length} pages (+ root, 404) → dist/  (${count} files)`);
}

main().catch((e) => { console.error(e); process.exit(1); });
