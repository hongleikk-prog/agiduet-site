# agiduet.com

Official website for AgiDuet — a bilingual (简体中文 / English) static product hub.
Zero dependencies: a small Node script renders plain HTML/CSS into `dist/`.

## Deploy (GitHub Pages)

The site is deployed with GitHub Pages from the `dist/` folder, using [`.github/workflows/pages.yml`](.github/workflows/pages.yml).

- **Trigger:** a push to `main`, or a manual **Run workflow** (`workflow_dispatch`).
- **Build:** Node 20, then `npm ci || npm install` and `npm run build`.
- **Publish:** `actions/configure-pages`, `actions/upload-pages-artifact` (`path: dist`), `actions/deploy-pages`.
- **Custom domain:** `www.agiduet.com` (written to `dist/CNAME` at build time from `site.url` in `src/config.mjs`). `dist/.nojekyll` is also emitted so GitHub does not run Jekyll.

Pages → Source is **GitHub Actions** (already set; the site deploys from `pages.yml`). DNS already points both `agiduet.com` and `www.agiduet.com` at GitHub Pages; the apex redirects to `www`.

## Local commands

```bash
npm run build     # decode icons/OG images/screenshots, then node scripts/build.mjs → writes dist/
npm run check     # verifies internal links, anchors, meta tags, hreflang, sitemap
npm run preview   # serves dist/ at http://localhost:4321
```

`npm run build` runs `node scripts/decode-assets.mjs && node scripts/build.mjs`. There are no npm dependencies, so a local `npm install` is optional. Node 18 or newer is enough locally (CI uses 20).

## Where things live

| File | What to edit |
|---|---|
| `src/config.mjs` | **All external links** (tool, Xiaohongshu, web game play link) and the contact email. The Ruinsoul page links only to the self-hosted web build at `/play/ruinsoul/` — no store or download links. |
| `src/content.mjs` | All page copy, Chinese and English. |
| `src/art.mjs` | Logo, favicon and two small line icons (inline SVG). No illustrations. |
| `public/assets/site.css` | Styles for every page except the homepage: the same black and white as the homepage and 灵犀 1.3, day by default and night when `synxi-theme.js` sets `data-theme="dark"`. The homepage has its own `synxi-home.css`; keep the colour tokens of the two in step. |
| `public/` | Copied as-is into `dist/` (`CNAME`, `.nojekyll`, `_headers`, icons, OG images, manifest). GitHub Pages ignores `_headers` (only Cloudflare Pages / Netlify read it), so its security and cache headers are not sent today; the CSP and referrer policy are set per page with `<meta>` instead. |
| `scripts/build.mjs` | Page templates, sitemap.xml, robots.txt, 404 page, and the `CNAME` / `.nojekyll` files. |
| `scripts/make-assets.mjs` | Dev-only: regenerates OG images (`public/og/*.png`) and PNG/ICO icons with local headless Chrome (`CHROME=/path/to/chrome node scripts/make-assets.mjs`). Not part of the build. |

## URLs

- `/` — the Chinese homepage (since 2026-12-20: the 灵犀 Synxi homepage, from `src/home/synxi-zh.html`); `/en/` is the English one. There is no automatic language redirect; `/zh/` is a redirect page to `/`. The switcher stores the chosen language in `localStorage` (`agiduet-lang`), which nothing reads yet.
- Chinese pages at the root, English under `/en/`: news home, `news/`, `lab/` (+ `lab/lingxi/`, `lab/arrival/`, `lab/ruinsoul/`, `lab/wanli/`), `contact/`. `/about/` and `/en/about/` (removed 2026-12) are redirect pages to `/` and `/en/`.
- Every page has a title, meta description, canonical, Open Graph tags, `hreflang` alternates (+ `x-default` → zh), and an entry in `sitemap.xml`.

## Who maintains what

Roles, the daily and weekly checklist, and what to do when something breaks: [`docs/MAINTENANCE.md`](docs/MAINTENANCE.md).

## Notes

- Cookie-free visit stats via GoatCounter (no consent banner). `count.js` is vendored at `public/assets/count.js` (copied from https://gc.zgo.at/count.js on 2026-12-01; upstream Last-Modified 2026-07-28, sha256 `792b7abd26c1fb6ae62906833e09a301251e2641816e69e4f95aba518f3fe3f0`) and loaded from `'self'`. The page CSP adds `https://agiduet.goatcounter.com` only to `img-src` and `connect-src` (sendBeacon, with an image fallback). `/play/wanli/` and `/play/ruinsoul/` keep their own CSP and do not load the script. Redirect stubs such as `/about/` also omit it.
- No cookies, web fonts or other third-party scripts.
- This is the brand site and says clearly that it is not an official government or visa site. Never add phone numbers, addresses or ID info. No human-handled services are offered (owner's decision, 2026-12-22): no filing or checking of arrival cards for people and no visa paperwork. Arrival cards are filled in by the visitor, on their own device, with `/tool/arrival/`.
- Product links live in `src/config.mjs`.
- The arrival card helper is self-hosted at `/tool/arrival/` (`public/tool/arrival/`, page shell from `arrivalToolPage()` in `scripts/build.mjs`). It is plain ES modules, no build step:
  - `mrz.js` (passport MRZ parsing, ICAO 9303 check digits and corrections), `countries.js` (the five official forms: field order, labels, submission window; update `CHECKED` when re-verified), `model.js` (checks, submission window, calendar reminder), `parse.js` (ticket/hotel screenshots): pure, tested by `scripts/arrival.test.mjs`.
  - `image.js`, `ocr.js`, `camera.js` (viewfinder with auto-capture), `store.js` (AES-GCM encrypted IndexedDB, non-extractable key), `app.js` (UI), `sw.js` (offline cache; `__BUILD__` is stamped with a content hash at build time).
  - OCR is Tesseract.js 5.1.1 (Apache-2.0), vendored in `ocr/`: `tesseract.min.js`, `worker.min.js`, the two LSTM cores from tesseract.js-core 5.1.1, and `eng`/`chi_sim` 4.0.0_best_int traineddata from `@tesseract.js-data`. Nothing is loaded from a CDN, so it works where CDNs are blocked.
  - Its own CSP (`TOOL_CSP`, also checked in `scripts/check.mjs`) adds `'wasm-unsafe-eval'`, `worker-src 'self'` and `blob:` images/media. No analytics on this page.

Binary icons, OG images and product screenshots (`assets/bin/shots/*.webp.b64` → `public/assets/shots/`) live as base64 text in `assets/bin/` and are decoded into `public/` automatically at the start of `npm run build`. The GitHub Pages build does not need Chrome. To redraw them, run `CHROME=/path/to/chrome node scripts/make-assets.mjs`, then refresh the `.b64` files in `assets/bin/`.

## Design rules

- Since 2026-12-22 every page follows 灵犀 1.3: white by day, near-black (`#0A0B0D`) by night, one solid button for the main action and hairline buttons for the rest. No colour accents. Links are told apart by their underline. Visitors can pick auto / day / night in the menu (`synxi-theme.js`, shared with the homepage). Mostly single column (720px text, 1040px for product rows).
- Real product screenshots only (fake sample data if a passport or name is visible). Products without screenshots get text only.
- Copy states facts. Unconfirmed numbers or dates are left out — the home page `changelog` in `src/content.mjs` stays empty (and hidden) until real entries are confirmed.

## Games: add to home screen and offline

- `scripts/build.mjs` → `writeGameOffline()` writes `manifest.webmanifest`, `pwa.js` (service-worker registration) and `sw.js` into `dist/play/wanli/` and `dist/play/ruinsoul/`. Each worker's scope is only its own game directory.
- The page, scripts, styles and config are cached on install, under a cache named with a hash of those files. Ruinsoul art (`art/`, ~35 MB) is not pre-downloaded: each image is cached the first time it is used, in a cache named with a hash of all art. New versions wait until the game's pages are closed (no `skipWaiting`), so a running game never mixes old scripts with new config.
- Home-screen icons: `assets/bin/icons/*.png.b64`, decoded into `public/play/<game>/icon-512.png` and `apple-touch-icon.png`. Saves stay in `localStorage`, as before.

## Self-hosted game: /play/wanli/

- `public/play/wanli/game.js` and `game.css` are the script and styles of the 万历种田录 single-file build (live workers.dev version of 2026-11-30, archived in the game's private source repo), moved out of the HTML. The Google Fonts link was removed (the game falls back to system Songti).
- `scripts/build.mjs` → `playWanliPage()` writes `dist/play/wanli/index.html`. Chinese only, one path.
- The game generates inline `style=""` attributes at runtime, so this page alone uses `GAME_CSP` (adds `style-src-attr 'unsafe-inline'`; scripts and `<style>` elements stay `'self'`). `scripts/check.mjs` enforces the strict CSP on every other page.
- Saves are in `localStorage` (`wlzt_save`), per origin.

## Self-hosted game: /play/ruinsoul/

- Built from the game's private source repo, branch `web-build`: `npm run build:web` (Vite `--mode web`, base `/play/ruinsoul/`, `VITE_WEB_RELEASE=1`). The web release shows no real-money entry points (no top-up, lifetime card, first-purchase gift or restore purchases), no debug/pay-simulation panel, and no Capacitor-only features. Saves are local only (`localStorage`, key `lxxb_save`); no login or cloud save.
- `public/play/ruinsoul/assets/game.js` and `game.css` are committed as-is. Config JSON, two small Capacitor web chunks and the WebP art (~35 MB) are one tar.gz split into `assets/bin/ruinsoul/part-NN.b64`; `scripts/decode-assets.mjs` extracts them into `public/play/ruinsoul/` (git-ignored) at the start of `npm run build`.
- To update: run `npm run build:web` in the game's source repo (or take the `ruinsoul-web` artifact from its `web-build` workflow), copy `dist-web/assets/game.{js,css}` here, and re-pack everything else from `dist-web/` (minus `index.html`) into the parts.
- `scripts/build.mjs` → `playRuinsoulPage()` writes `dist/play/ruinsoul/index.html`. Like /play/wanli/ it uses `GAME_CSP` (only `style-src-attr 'unsafe-inline'` added, for runtime `style=""` attributes); scripts stay `'self'`. The game injects its UI-chrome CSS through a constructed stylesheet, so no `<style>` element is needed.

## Daily news homepage (2026-12)

- `/` (Chinese UI) and `/en/` (English UI) show the latest valid `news/YYYY-MM-DD.json`; `/news/` and `/news/YYYY-MM-DD/` (plus `/en/news/…`) are the archive. Rendered at build time — no client-side news fetch, so the news pages need no extra script-src exceptions.
- Products moved to `/lab/` (`/lab/lingxi/`, `/lab/arrival/`, `/lab/ruinsoul/`, `/lab/wanli/`; English under `/en/lab/`). Old `/zh/…` and `/en/<product>/` URLs are static redirect pages. Games stay at `/play/wanli/` and `/play/ruinsoul/`.
- Format, rules and the submission flow: `news/README.md`. Each item must include `title` / `summary` (Chinese, shown on `/`) and `title_en` / `summary_en` (English, shown on `/en/`). Validation: `scripts/news-lib.mjs` (build skips invalid files and keeps going; CI fails on them, including when English fields are missing or still in Chinese). News JSON must not contain personal or team names (see `PERSONAL_INFO_TERMS` in `scripts/news-lib.mjs`).
- Workflows: `news-check.yml` (pull_request, read-only, runs main's `scripts/news-ci.mjs` against the PR file) → `news-merge.yml` (workflow_run, runs from main; re-verifies, squash-merges, dispatches `pages.yml`, or opens a `news-failed` issue). `pages.yml` also runs on a schedule (08:50 and 00:05 SGT).
- Permissions come from the `permissions:` blocks in the workflow YAML, so no repo-settings change is needed. GitHub starts from the repo default (even if it is read-only) and then applies the YAML, which can add write scopes. Only `pull_request` runs from forks are forced to read-only. Per workflow:
  - `news-check.yml`: `contents: read`, `pull-requests: read`.
  - `news-merge.yml`: everything else `{}`; the job gets `contents`, `pull-requests`, `issues` and `actions: write`.
  - `pages.yml`: `contents: read`, `pages: write`, `id-token: write`.

  A merge made with `GITHUB_TOKEN` does not create a `push` run, so `news-merge.yml` starts the deploy with `workflow_dispatch`, which always creates a run (needs `actions: write`). "Allow GitHub Actions to create and approve pull requests" is not needed: the workflows merge, comment and open issues, but never create or approve PRs.
- Preview with sample data: `NEWS_DIR=/path/to/dir node scripts/build.mjs` (never set in CI).
