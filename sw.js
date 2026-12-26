// Guarda la app en el móvil para abrirla sin cobertura. Los datos van aparte.
const CACHE = 'mp-v10';
const FILES = ['./','index.html','styles.css','config.js','manifest.webmanifest','brand/mp.svg','brand/logo-oscuro.svg','brand/fondo.svg',
  ...['core','cloud','store','logic','ui','views','workout','community','running','rewards','social','builder','migrate','main'].map(n => `js/${n}.js`)];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || /^\/(rest|auth)\//.test(url.pathname)) return; // los datos y mapas no se guardan aquí
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; })
    .catch(() => caches.match(e.request, {ignoreSearch:true}).then(r => r || caches.match('index.html'))));
});
