// Offline support: cache the app shell so solo modes work without a connection.
const CACHE = 'bulls-cows-v2.0.0';
const SHELL = [
  '/', '/index.html', '/style.css', '/config.js', '/icon.svg', '/manifest.webmanifest',
  '/js/main.js', '/js/router.js', '/js/store.js', '/js/ui.js', '/js/engine.js',
  '/js/game.js', '/js/pages.js', '/js/online.js', '/js/achievements.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  // Network first so updates show up right away; fall back to the cache offline.
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(event.request, copy));
        }
        return response;
      })
      .catch(() => caches.match(event.request).then((hit) => hit || caches.match('/'))),
  );
});
