const CACHE_NAME = 'alfred-kastler-v2';
const STATIC_CACHE = [
  '/manifest.json',
  '/icons/logo-ak-removebg.png',
  '/icons/logo-ak-removebg-preview.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(STATIC_CACHE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(
        names.filter((n) => n !== CACHE_NAME).map((n) => caches.delete(n))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);

  if (req.method !== 'GET' || url.pathname.startsWith('http://localhost:5000/api/')) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).catch(() => new Response('Pas de connexion', { status: 503 }))
    );
    return;
  }

  if (url.pathname.startsWith('/icons/')) {
    event.respondWith(caches.match(req).then((res) => res || fetch(req)));
  }
});
