/* Relative paths keep this worker inside its GitHub Pages repository scope. */
const CACHE = 'light-atelier-mirror-v1.0.0';
const SHELL = [
  './', './index.html', './css/styles.css', './assets/favicon.svg',
  './js/app.js', './js/physics.js', './js/geometry.js', './js/diagram.js',
  './js/bench3d.js', './js/screen.js', './js/notebook.js',
  './assets/vendor/three/three.module.min.js', './assets/vendor/three/three.core.min.js',
  './assets/vendor/three/OrbitControls.js', './docs/MODEL_CARD.md',
];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('light-atelier-mirror-') && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin || !url.href.startsWith(self.registration.scope)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const response = await fetch(event.request);
      if (response.ok) {
        // Storage exhaustion must not turn a successful online request into an error.
        try { await cache.put(event.request, response.clone()); } catch { /* Network response remains usable. */ }
      }
      return response;
    } catch {
      const cached = await cache.match(event.request, { ignoreSearch: true });
      if (cached) return cached;
      if (event.request.mode === 'navigate') {
        const index = await cache.match(new URL('./index.html', self.registration.scope));
        if (index) return index;
      }
      return new Response('This file is unavailable offline.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    }
  })());
});
