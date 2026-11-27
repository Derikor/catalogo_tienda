const CACHE_NAME = 'tienda-flor-v1';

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
    caches.open(CACHE_NAME).then((cache) =>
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
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);

  // Consultas a la API y recursos externos (como fotos en Supabase): siempre por red
  if (url.pathname.startsWith('/api/') || url.origin !== self.location.origin) {
    event.respondWith(fetch(event.request));
    return;
  }

  // Archivos estáticos de la app: responder desde caché si existe y actualizar en segundo plano
  event.respondWith(
    caches.match(event.request).then((cached) => {
      const red = fetch(event.request)
        .then((res) => {
          if (res && res.status === 200) {
            const copia = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copia));
          }
          return res;
        })
        .catch(() => cached);

      return cached || red;
    })
  );
});