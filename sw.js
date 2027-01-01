// ALM-APP service worker: app-shell cache + runtime cache for pinned CDN libs.
const VERSION = 'alm-app-v1.3.0';
const SHELL = ['./','index.html','css/fonts.css?v=130','css/app.css?v=130','js/app.js?v=130','js/core.js?v=130',
  'js/tools-pdf.js?v=130','js/tools-image.js?v=130','js/branding.js?v=130','js/codecs.js?v=130','js/pdf2word.js?v=130','manifest.webmanifest?v=130','icons/icon.svg?v=130','icons/icon-maskable.svg'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(k => k !== VERSION && k !== VERSION + '-cdn').map(k => caches.delete(k))
  )).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  // Pinned CDN libraries: cache-first (immutable versioned URLs)
  if (url.hostname === 'cdn.jsdelivr.net') {
    e.respondWith(caches.open(VERSION + '-cdn').then(async cache => {
      const hit = await cache.match(e.request);
      if (hit) return hit;
      const res = await fetch(e.request);
      if (res.ok || res.type === 'opaque') cache.put(e.request, res.clone());
      return res;
    }));
    return;
  }
  if (url.origin !== location.origin) return; // e.g. OCR language data: network, browser HTTP cache
  // App shell: network-first with cache fallback (fresh code, offline dashboard)
  e.respondWith(fetch(e.request).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); }
    return res;
  }).catch(async () => (await caches.match(e.request)) || caches.match('index.html')));
});
