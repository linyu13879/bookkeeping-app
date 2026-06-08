const CACHE_NAME = 'bookkeeping-v2.3';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './icons/icon-512.jpg'
];
const CDN_URLS = [
  'https://unpkg.com/react@18/umd/react.production.min.js',
  'https://unpkg.com/react-dom@18/umd/react-dom.production.min.js',
  'https://unpkg.com/@babel/standalone/babel.min.js',
  'https://cdn.tailwindcss.com'
];

// Install: precache app shell
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      // Cache app shell first (critical)
      const shellPromise = cache.addAll(APP_SHELL).catch(err => console.log('[SW] Shell cache failed:', err));
      // Cache CDN resources in background (non-blocking)
      const cdnPromise = cache.addAll(CDN_URLS).catch(err => console.log('[SW] CDN cache failed (will try stale-while-revalidate):', err));
      return Promise.all([shellPromise, cdnPromise]);
    })
  );
  self.skipWaiting();
});

// Activate: clean old caches
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((names) =>
      Promise.all(names.filter(n => n !== CACHE_NAME).map(n => caches.delete(n)))
    )
  );
  self.clients.claim();
});

// Fetch: strategy based on resource type
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // App shell: cache-first
  if (APP_SHELL.some(s => url.pathname.endsWith(s.replace('./', '/')))) {
    event.respondWith(
      caches.match(event.request).then(cached => cached || fetch(event.request))
    );
    return;
  }

  // CDN resources: stale-while-revalidate
  if (CDN_URLS.some(c => event.request.url.startsWith(c.split('/').slice(0, 3).join('/')))) {
    event.respondWith(
      caches.open(CACHE_NAME).then(cache =>
        cache.match(event.request).then(cached => {
          const fetchPromise = fetch(event.request).then(response => {
            if (response.ok) cache.put(event.request, response.clone());
            return response;
          }).catch(() => cached);
          return cached || fetchPromise;
        })
      )
    );
    return;
  }

  // Everything else: network-first, fallback to cache
  event.respondWith(
    fetch(event.request).then(response => {
      if (response.ok) {
        const clone = response.clone();
        caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
      }
      return response;
    }).catch(() => caches.match(event.request))
  );
});
