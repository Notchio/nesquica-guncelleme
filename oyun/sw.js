// Nesquica — internetsiz çalışma (otomatik üretildi, elle değiştirme)
const VERSION = '328ddec19371';
const CACHE = 'nesquica-' + VERSION;
const FILES = ["./","css/style.css","data/daily.js","data/dict.js","data/events.js","data/levels.js","fonts/baloo-2-latin-600-normal.woff2","fonts/baloo-2-latin-700-normal.woff2","fonts/baloo-2-latin-800-normal.woff2","fonts/baloo-2-latin-ext-600-normal.woff2","fonts/baloo-2-latin-ext-700-normal.woff2","fonts/baloo-2-latin-ext-800-normal.woff2","fonts/nunito-latin-700-normal.woff2","fonts/nunito-latin-800-normal.woff2","fonts/nunito-latin-ext-700-normal.woff2","fonts/nunito-latin-ext-800-normal.woff2","icon.png","icons/icon-180.png","icons/icon-192.png","icons/icon-512.png","index.html","js/app.js","js/audio.js","js/board.js","js/capacitor.js","js/config.js","js/content.js","js/fx.js","js/icons.js","js/mp.js","js/mq.js","js/native.js","js/places.js","js/scene.js","js/store.js","manifest.webmanifest"];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('nesquica-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || !req.url.startsWith(self.registration.scope)) return;
  e.respondWith(caches.open(CACHE).then(c => c.match(req, { ignoreSearch: true }).then(r => {
    if (r) return r;
    if (req.mode === 'navigate') return c.match('./');
    return fetch(req);
  })));
});
