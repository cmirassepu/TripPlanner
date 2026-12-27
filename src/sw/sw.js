/**
 * Service worker — §12.2.
 *
 *   · App shell: precache al instalar, estrategia cache-first. Lo cacheado no
 *     se toca hasta la siguiente versión: una versión entra entera o no entra.
 *   · Datos: en IndexedDB, NO aquí. La caché se puede volver a descargar; el
 *     registro del usuario, no.
 *   · Actualización: se comprueba al arrancar con red, pero **nunca se activa
 *     sola durante un viaje activo**. Que la app se recargue con una versión
 *     nueva a mitad de una jornada, sin red para arreglar nada si algo va mal,
 *     es el peor momento posible. La app manda `SKIP_WAITING` cuando le parece
 *     seguro.
 */

/**
 * `__BUILD__` lo sustituye `scripts/build.ts` por el hash del contenido de
 * `app.js` + `app.css`. Sin eso el nombre de la caché nunca cambia, el
 * `install` reutiliza lo ya cacheado y **una versión nueva jamás llega a un
 * teléfono que ya la tenga instalada**: exactamente el fallo que deja la app
 * congelada en la versión con la que saliste de viaje.
 */
const VERSION = '__BUILD__';
const CACHE = `guia-viaje-${VERSION}`;

const SHELL = [
  './',
  './index.html',
  './app.js',
  './app.css',
  './manifest.json',
  './icon-180.png',
  './icon-192.png',
  './icon-512.png',
  './fonts/bricolage-latin.woff2',
  './data/sevilla-test.trip.json',
];

self.addEventListener('install', (event) => {
  // Sin skipWaiting: la versión nueva espera a que la app diga que se puede.
  event.waitUntil(
    // `cache: 'reload'` se salta la caché HTTP del navegador: GitHub Pages
    // sirve con diez minutos de caducidad, y sin esto una caché nueva podría
    // llenarse con archivos de la versión anterior. `addAll` es todo o nada:
    // si falla una sola descarga, esta versión no se instala y sigue la vieja.
    caches.open(CACHE).then((cache) => cache.addAll(SHELL.map((url) => new Request(url, { cache: 'reload' })))),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      // Sólo las propias: `tour/` comparte origen y guarda ahí sus audios.
      await Promise.all(names.filter((n) => n.startsWith('guia-viaje-') && n !== CACHE).map((n) => caches.delete(n)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== location.origin) return;
  // El recorrido de los hoteles tiene su propio service worker.
  if (url.href.startsWith(`${self.registration.scope}tour/`)) return;

  event.respondWith(
    (async () => {
      const cached = await caches.match(request, { ignoreSearch: true });
      // Cache-first y nada más. Antes se refrescaba cada archivo de fondo, y
      // con wifi de hotel eso podía dejar `app.js` nuevo con `app.css` viejo, y
      // además se saltaba la espera de §12.2. Una versión nueva llega sólo por
      // `install`, entera, cuando cambia este archivo.
      if (cached) return cached;

      try {
        const response = await fetch(request);
        if (response.ok) {
          const cache = await caches.open(CACHE);
          cache.put(request, response.clone());
        }
        return response;
      } catch {
        // Navegación sin red y sin caché: se sirve el armazón y la app se
        // encarga desde IndexedDB.
        if (request.mode === 'navigate') {
          const shell = await caches.match('./index.html');
          if (shell) return shell;
        }
        return new Response('Sin conexión', { status: 503, statusText: 'Sin conexión' });
      }
    })(),
  );
});
