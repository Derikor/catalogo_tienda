const CACHE_ESTATICO = 'tienda-flor-v2';
const CACHE_DATOS_IMGS = 'tienda-flor-datos-imgs-v1';

const ARCHIVOS_ESTATICOS = [
  '/',
  '/index.html',
  '/css/styles.css',
  '/js/app.js',
  '/manifest.json',
  '/img/icono-tienda.png',
  '/img/tienda-fondo.jpg',
  '/img/cat-abarrotes.png',
  '/img/cat-panaderia.png',
  '/img/cat-snacks.png',
  '/img/cat-bebidas.png',
  '/img/cat-lacteos.png',
  '/img/cat-limpieza.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_ESTATICO).then((cache) =>
      Promise.allSettled(
        ARCHIVOS_ESTATICOS.map((ruta) =>
          cache.add(ruta).catch(() => null)
        )
      )
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  const cachesVigentes = [CACHE_ESTATICO, CACHE_DATOS_IMGS];
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => !cachesVigentes.includes(key))
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);
  const esApiProductos =
    url.origin === self.location.origin && url.pathname === '/api/productos';
  const esImagen =
    event.request.destination === 'image' ||
    /\.(png|jpg|jpeg|webp|gif|svg)$/i.test(url.pathname);

  // 1. Productos (/api/productos) e imágenes: red primero y caché como respaldo
  if (esApiProductos || esImagen) {
    event.respondWith(
      fetch(event.request)
        .then((res) => {
          if (res && (res.status === 200 || res.type === 'opaque')) {
            const copia = res.clone();
            caches
              .open(CACHE_DATOS_IMGS)
              .then((cache) => cache.put(event.request, copia));
          }
          return res;
        })
        .catch(() => caches.match(event.request))
    );
    return;
  }

  // Otras rutas de API (login, etc.): siempre por red
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(fetch(event.request));
    return;
  }

  // 2. Archivos estáticos de la app: caché primero con actualización en segundo plano
  event.respondWith(
    caches.match(event.request).then((cached) => {
      const red = fetch(event.request)
        .then((res) => {
          if (res && res.status === 200) {
            const copia = res.clone();
            caches
              .open(CACHE_ESTATICO)
              .then((cache) => cache.put(event.request, copia));
          }
          return res;
        })
        .catch(() => cached);

      return cached || red;
    })
  );
});