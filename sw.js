/* Kapı Bul – sadece uygulama kabuğu ve otomatik güncelleme.
   Harita arşivi yok: belediye harita görüntüleri ve veriler her zaman doğrudan ağdan gelir. */
const SHELL = 'kb-shell-v35';
const SHELL_FILES = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];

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
  if (u.origin !== self.location.origin) return; /* başka sitelere giden istekler olduğu gibi geçer */
  e.respondWith(
    fetch(new Request(req, { cache: 'no-cache' }))
      .then(res => { if (res.ok) caches.open(SHELL).then(c => c.put(req, res.clone())); return res; })
      .catch(() => caches.match(req, { ignoreSearch: true }))
  );
});
