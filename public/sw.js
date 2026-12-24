'use strict';
// File Nanban by CodeQor — offline shell.
// NETWORK-FIRST for the app shell (HTML/CSS/JS) so a new design is never
// mixed with stale cached files (that once showed giant unstyled icons).
// Cache is only the offline fallback. Vendor libraries + OCR data are
// cache-first (large, versioned by package). API data is NEVER cached.
const CACHE = 'file-nanban-v4';
const SHELL = ['/', '/index.html', '/app.js', '/lib-fn.js', '/tools-editors.js',
  '/tools-convert.js', '/tools-hub.js', '/styles.css', '/manifest.webmanifest', '/icon.svg'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting())
  );
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  const isShell = url.pathname === '/' || /\.(html|css|js|webmanifest)$/.test(url.pathname);
  if (isShell) {
    // Network first: always the newest matching HTML+CSS+JS together.
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return res;
        })
        .catch(() => caches.match(request, { ignoreSearch: true })
          .then((cached) => cached || caches.match('/index.html')))
    );
    return;
  }
  // Vendor libraries, OCR language data, icons: cache-first.
  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy));
        }
        return res;
      });
    })
  );
});
