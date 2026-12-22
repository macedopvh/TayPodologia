const CACHE_NAME = 'tay-podologia-v15';
const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './manifest.json'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS_TO_CACHE))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((key) => key.startsWith('tay-podologia-') && key !== CACHE_NAME).map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const requestUrl = new URL(event.request.url);
  if (requestUrl.origin === self.location.origin && (requestUrl.pathname.startsWith('/api/') || requestUrl.pathname === '/blog' || requestUrl.pathname === '/blog/' || requestUrl.pathname === '/blog/index.html' || requestUrl.pathname === '/sitemap.xml' || requestUrl.pathname === '/robots.txt')) return;

  if (requestUrl.origin === self.location.origin && /^\/images\/tay-hero-(600|1122)-v1\.webp$/.test(requestUrl.pathname)) {
    event.respondWith(caches.open(CACHE_NAME).then(async cache => {
      const cached = await cache.match(event.request);
      if (cached) return cached;
      const response = await fetch(event.request);
      if (response.ok) await cache.put(event.request,response.clone()).catch(() => {});
      return response;
    }));
    return;
  }
  event.respondWith(
    caches.match(event.request).then((cached) => {
      const fetchPromise = fetch(event.request)
        .then((response) => {
          if (response && response.status === 200 && response.type === 'basic') {
            const responseClone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, responseClone));
          }
          return response;
        })
        .catch(() => cached);
      const url = new URL(event.request.url);
      const formulario = url.origin === self.location.origin && url.pathname.startsWith('/pre-agendamento/');
      return event.request.mode === 'navigate' || formulario ? fetchPromise : cached || fetchPromise;
    })
  );
});
