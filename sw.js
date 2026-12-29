/* Kapı Bul – uygulama kabuğu ve otomatik güncelleme.
   İndirilen mahalle verisi burada değil, IndexedDB'de durur (index.html). */
const SHELL = 'kb-shell-v61';
const SHELL_FILES = ['./', './index.html', './manifest.webmanifest', './leaflet.min.js', './leaflet.min.css', './maplibre-gl.js', './maplibre-gl.css', './fonts/noto/0-255.pbf', './fonts/noto/256-511.pbf', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(SHELL_FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  /* eski arşivleri (harita parçaları, veri) telefondan sil */
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== SHELL).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com') { /* yazı tipi: önce telefondaki */
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
      const copy = res.clone(); caches.open(SHELL).then(c => c.put(req, copy)); return res; })));
    return;
  }
  if (u.origin !== self.location.origin) return; /* başka sitelere giden istekler olduğu gibi geçer */
  /* önce ağ; 3 sn içinde gelmezse (asansör, zayıf çekim) telefondaki kopya */
  const net = fetch(new Request(req, { cache: 'no-cache' }))
    .then(res => { if (res.ok) { const copy = res.clone(); caches.open(SHELL).then(c => c.put(req, copy)); } return res; });
  e.waitUntil(net.catch(() => {}));
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => !hit ? net :
    Promise.race([net.catch(() => hit), new Promise(r => setTimeout(() => r(hit), 3000))])));
});
