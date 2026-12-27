/**
 * Service worker del recorrido, con ámbito `tour/`.
 *
 * Al revés que el de la app del viaje, va primero a la red: un cambio en un
 * recorrido, o la baja de un hotel, tiene que llegar a todos en seguida. Si no
 * hay red (o tarda), sale lo guardado. Los audios no pasan por aquí: la página
 * los guarda en su propia caché al pulsar «Download for offline».
 */
const CACHE = 'tour-shell-v2';
const PATIENCE = 4000;
const SHELL = ['./', './tour.js', './tour.css', './bricolage-latin.woff2', './data/hotels.json', './data/seville-demo.json', './data/triana-express.json'];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(names.filter((n) => n.startsWith('tour-shell-') && n !== CACHE).map((n) => caches.delete(n)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/audio/')) return;

  // La página es la misma para todos los hoteles: se guarda sin el `?h=`.
  const key = request.mode === 'navigate' ? new URL('./', self.registration.scope).href : request.url;
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const fromNet = fetch(request).then((r) => {
        if (r.ok) cache.put(key, r.clone()).catch(() => {});
        return r;
      });
      const saved = await cache.match(key);
      if (!saved) return fromNet;
      const late = new Promise((resolve) => setTimeout(() => resolve(saved), PATIENCE));
      return Promise.race([fromNet.catch(() => saved), late]);
    })(),
  );
});
