const CACHE_NAME = 'alfred-kastler-v3';
const STATIC_CACHE = [
  '/manifest.json',
  '/icons/logo-ak-removebg.png',
  '/icons/logo-ak-removebg-preview.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => Promise.all(
        STATIC_CACHE.map(url =>
          cache.add(url).catch(() => null)
        )
      ))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(
        names.filter((n) => n.startsWith('alfred-kastler-') && n !== CACHE_NAME).map((n) => caches.delete(n))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);

  if (req.method !== 'GET' || url.pathname.startsWith('/api/')) return;

  // Navigation directe par le navigateur.
  // Compatible avec les liens QR et Safari.

  if (req.mode === 'navigate') return;

  if (url.pathname.startsWith('/icons/')) {
    event.respondWith(caches.match(req).then((res) => res || fetch(req)));
  }
});
