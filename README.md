# agiduet.com

Official website for AgiDuet — a bilingual (简体中文 / English) static product hub.
Zero dependencies: a small Node script renders plain HTML/CSS into `dist/`.

## Cloudflare Pages settings

| Setting | Value |
|---|---|
| Framework preset | None |
| **Build command** | `npm run build` |
| **Build output directory** | `dist` |
| Node version | 18 or newer (no `npm install` needed — there are no dependencies) |

## Local commands

```bash
npm run build     # node scripts/build.mjs  → writes dist/
npm run check     # verifies internal links, anchors, meta tags, hreflang, sitemap
npm run preview   # serves dist/ at http://localhost:4321
```

## Where things live

| File | What to edit |
|---|---|
| `src/config.mjs` | **All external links** (tool, order page, Xiaohongshu, web game play link) and the contact email. The Ruinsoul game page intentionally has no store links — only a short status line. |
| `src/content.mjs` | All page copy, Chinese and English. |
| `src/art.mjs` | Logo, favicon and product illustrations (inline SVG). |
| `public/assets/site.css` | Styles (light + dark mode). |
| `public/` | Copied as-is into `dist/` (`_headers`, icons, OG images, manifest). |
| `scripts/build.mjs` | Page templates, sitemap.xml, robots.txt, 404 page. |
| `scripts/make-assets.mjs` | Dev-only: regenerates OG images (`public/og/*.png`) and PNG/ICO icons with local headless Chrome (`CHROME=/path/to/chrome node scripts/make-assets.mjs`). Not part of the build. |

## URLs

- `/` — sends visitors to `/en/` when the browser prefers English, otherwise to `/zh/` (Chinese fallback; without JavaScript it goes to `/zh/`). A language chosen with the switcher is remembered in `localStorage`.
- `/zh/` and `/en/` each have: home, `arrival/`, `ruinsoul/`, `wanli/`, `about/`, `contact/`.
- Every page has a title, meta description, canonical, Open Graph tags, `hreflang` alternates (+ `x-default` → zh), and an entry in `sitemap.xml`.

## Notes

- No trackers, analytics, cookies, web fonts or third-party scripts.
- This is the brand site and says clearly that it is not an official government or visa site. Never add phone numbers, addresses or ID info.
- The product links currently point to the temporary `workers.dev` addresses. When official addresses exist, update `src/config.mjs`.

Binary icons and OG images live as base64 text in `assets/bin/` and are decoded into `public/` automatically at the start of `npm run build`. The regular Cloudflare build does not need Chrome. To redraw them, run `CHROME=/path/to/chrome node scripts/make-assets.mjs`, then refresh the `.b64` files in `assets/bin/`.
