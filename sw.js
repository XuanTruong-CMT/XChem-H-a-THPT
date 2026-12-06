/* X-Chem Visual v18.2.1 Modular — Offline PWA Service Worker */
const CACHE_NAME = 'xchem-visual-v18.2.1-gold-full';

const PRECACHE_LOCAL = [
  './',
  './index.html',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './icons/icon.svg',
  './icons/og-cover.png',
  './10/ch1.js',
  './10/ch2.js',
  './10/ch3.js',
  './10/ch4.js',
  './10/ch5.js',
  './10/ch6.js',
  './10/ch7.js',
  './11/ch1.js',
  './11/ch2.js',
  './11/ch3.js',
  './11/ch4.js',
  './11/ch5.js',
  './11/ch6.js',
  './12/ch1.js',
  './12/ch2.js',
  './12/ch3.js',
  './12/ch4.js',
  './12/ch5.js',
  './12/ch6.js',
  './12/ch7.js',
  './12/ch8.js'
];

const PRECACHE_CDN = [
  'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css',
  'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js',
  'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/contrib/mhchem.min.js',
  'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/contrib/auto-render.min.js',
  'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/fonts/KaTeX_Main-Regular.woff2',
  'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/fonts/KaTeX_Main-Bold.woff2',
  'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/fonts/KaTeX_Math-Italic.woff2',
  'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/fonts/KaTeX_Size1-Regular.woff2',
  'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/fonts/KaTeX_Size2-Regular.woff2',
  'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/fonts/KaTeX_AMS-Regular.woff2',
  'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/fonts/KaTeX_SansSerif-Regular.woff2',
  'https://cdn.jsdelivr.net/npm/3dmol@2.4.2/build/3Dmol-min.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await cache.addAll(PRECACHE_LOCAL);
      await Promise.allSettled(
        PRECACHE_CDN.map((url) =>
          fetch(url, { mode: 'cors', cache: 'reload' })
            .then((res) => (res && res.ok ? cache.put(url, res) : null))
            .catch(() => null)
        )
      );
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k.startsWith('xchem-visual-') && k !== CACHE_NAME)
          .map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

function isCacheableCdn(url) {
  return (
    url.hostname === 'cdn.jsdelivr.net' ||
    url.hostname === 'fonts.googleapis.com' ||
    url.hostname === 'fonts.gstatic.com' ||
    url.hostname === '3dmol.org'
  );
}

function isChapterBankRequest(url) {
  return url.origin === self.location.origin && /\/(?:10|11|12)\/ch\d+\.js$/.test(url.pathname);
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // 1. HTML / App Shell navigation: Network-first, fallback to cached index.html
  if (
    req.mode === 'navigate' ||
    (url.origin === self.location.origin && (url.pathname === '/' || url.pathname.endsWith('/index.html')))
  ) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put('./index.html', copy));
          }
          return res;
        })
        .catch(() =>
          caches.match(req).then((hit) => hit || caches.match('./index.html') || caches.match('./'))
        )
    );
    return;
  }

  // 2. Modular chapter banks (10/, 11/, 12/): Network-first for immediate question updates, fallback to Cache offline
  if (isChapterBankRequest(url)) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req))
    );
    return;
  }

  // 3. Same-origin static assets (manifest, icons): Cache-first with background refresh
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(req).then((cached) => {
        const netFetch = fetch(req)
          .then((res) => {
            if (res && res.ok) {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((c) => c.put(req, copy));
            }
            return res;
          })
          .catch(() => cached);
        return cached || netFetch;
      })
    );
    return;
  }

  // 4. KaTeX CSS/JS/woff2 fonts, 3Dmol CDN & Google Fonts: Cache-first for instant Offline rendering
  if (isCacheableCdn(url)) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req)
          .then((res) => {
            if (res && (res.ok || res.type === 'opaque')) {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((c) => c.put(req, copy));
            }
            return res;
          })
          .catch(() => cached || new Response('', { status: 504, statusText: 'Offline' }));
      })
    );
  }
});
