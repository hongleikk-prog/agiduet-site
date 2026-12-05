// 离线缓存：打开过一次以后，没网也能打开工具和本机保存的对照卡。
// 页面和脚本随版本更新（BUILD 由 scripts/build.mjs 在构建时填入）；识别程序和识别包版本固定，用到时才下载并长期缓存。
const BUILD = '__BUILD__';
const SHELL = `arrival-shell-${BUILD}`;
const OCR = 'arrival-ocr-tesseract-5.1.1';
const FILES = ['./', 'app.css', 'app.js', 'countries.js', 'model.js', 'mrz.js', 'parse.js', 'image.js', 'ocr.js', 'camera.js', 'store.js', 'manifest.webmanifest', 'ocr/tesseract.min.js', 'ocr/worker.min.js'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('arrival-') && k !== SHELL && k !== OCR).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const scope = new URL(self.registration.scope);
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  const rel = url.pathname.slice(scope.pathname.length);
  // 识别包、识别程序：先用缓存，没有再下载并存起来。
  if (rel.startsWith('ocr/core/') || rel.startsWith('ocr/lang/')) {
    e.respondWith(caches.open(OCR).then(async (c) => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) c.put(req, res.clone());
      return res;
    }));
    return;
  }
  // 页面：先联网拿最新的，没网用缓存。
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).catch(() => caches.match('./', { cacheName: SHELL })));
    return;
  }
  e.respondWith(caches.match(req, { cacheName: SHELL, ignoreSearch: true }).then((hit) => hit || fetch(req)));
});
