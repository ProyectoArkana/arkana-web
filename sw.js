// Service worker de Arkana.
// - La interfaz y el arte se guardan al instalar: el sitio abre sin conexión.
// - Los datos públicos del API (/api/public, /health) usan "red primero" con copia de respaldo.
// - Las rutas con sesión (/api/auth, /api/users, /api/cards, /api/admin) nunca se guardan en caché.
const VERSION = 'arkana-web-v2';
const SHELL = `${VERSION}-shell`;
const DATA = `${VERSION}-data`;

const PRECACHE = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/styles.css',
  'js/app.js',
  'js/api.js',
  'js/config.js',
  'assets/img/emblem.png',
  'assets/img/fenix_igneo.png',
  'assets/img/logo.png',
  'assets/img/mark.png',
  'assets/img/medusa_nebulosa.png',
  'assets/img/menu_bg.jpg',
  'assets/cards/aguila_escarlata.jpg',
  'assets/cards/buho_carmesi.jpg',
  'assets/cards/buho_niveo.jpg',
  'assets/cards/cabra_rosada.jpg',
  'assets/cards/caiman_acido.jpg',
  'assets/cards/ciervo_del_alba.jpg',
  'assets/cards/cobra_violeta.jpg',
  'assets/cards/colibri_jade.jpg',
  'assets/cards/conejo_lunar.jpg',
  'assets/cards/cuervo_granate.jpg',
  'assets/cards/delfin_estelar.jpg',
  'assets/cards/elefante_dorado.jpg',
  'assets/cards/fenix_igneo.jpg',
  'assets/cards/foca_lunar.jpg',
  'assets/cards/jabali_jade.jpg',
  'assets/cards/jaguar_supernova.jpg',
  'assets/cards/kiwi_musgo.jpg',
  'assets/cards/leon_corona.jpg',
  'assets/cards/lince_rosa.jpg',
  'assets/cards/llama_nimbus.jpg',
  'assets/cards/lobo_magma.jpg',
  'assets/cards/medusa_nebulosa.jpg',
  'assets/cards/murcielago_aurora.jpg',
  'assets/cards/oso_polar_boreal.jpg',
  'assets/cards/pavo_real_arcano.jpg',
  'assets/cards/pinguino_austral.jpg',
  'assets/cards/quetzal_esmeralda.jpg',
  'assets/cards/rinoceronte_marfil.jpg',
  'assets/cards/salamandra_rubi.jpg',
  'assets/cards/toro_cobrizo.jpg',
  'assets/cards/tortuga_cosmica.jpg',
  'assets/cards/ursa_ambar.jpg',
  'assets/cards/zorro_carmesi.jpg',
  'assets/icons/apple-touch-icon.png',
  'assets/icons/favicon.png',
  'assets/icons/icon-192.png',
  'assets/icons/icon-512.png',
  'assets/icons/maskable-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL).then((cache) => cache.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const isPublicApi = (url) => url.pathname.startsWith('/api/public/') || url.pathname === '/health';

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  // API: solo los datos públicos tienen respaldo sin conexión
  if (url.origin !== self.location.origin) {
    if (isPublicApi(url) && !request.headers.has('Authorization')) {
      event.respondWith(
        fetch(request)
          .then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(DATA).then((cache) => cache.put(request, copy));
            }
            return res;
          })
          .catch(() => caches.match(request).then((hit) => hit || Response.error())),
      );
    }
    return; // fuentes y rutas con sesión: directo a la red
  }

  // Navegación: la página principal desde caché si no hay red
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.match('index.html')));
    return;
  }

  // El APK se descarga siempre de la red: no se guarda en caché (pesa decenas de MB)
  if (url.pathname.endsWith('.apk')) return;

  // Recursos propios: caché primero, red como respaldo
  event.respondWith(
    caches.match(request).then((hit) => hit || fetch(request).then((res) => {
      if (res.ok) {
        const copy = res.clone();
        caches.open(SHELL).then((cache) => cache.put(request, copy));
      }
      return res;
    })),
  );
});
