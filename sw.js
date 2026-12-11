/* Kapı Bul – çevrimdışı arşiv
   - Sayfa dosyaları: önce ağ, olmazsa kayıtlı kopya
   - Belediye harita görüntüleri ve sokak verileri: önce ağ (güncel), başarılıysa kopyayı yenile;
     ağ yoksa ya da yavaşsa telefondaki kopya
   Sadece kullanıcının zaten görüntülediği parçalar kaydedilir; toplu indirme yapılmaz. */
const SHELL = 'kb-shell-v5';
const TILES = 'kb-tiles-v4';
const DATA = 'kb-data-v1';
const MAX_TILES = 120; /* 1024 px parçalar: her biri eskisinin 4 katı alan */ /* Android Chrome her parçayı ~7 MB sayıyor; son baktığın ~300 parça saklanır */
const SHELL_FILES = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(SHELL_FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => ![SHELL, TILES, DATA].includes(k)).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
/* sadece yakın zoomdaki kalıcı katmanlar; arama vurguları saklanmaz */
function keepTile(u) {
  const sld = u.searchParams.get('SLD_BODY') || '';
  if (sld.includes('eski_kapi_no') || sld.includes('<ogc:PropertyName>kapi_no</ogc:PropertyName><ogc:Literal>')) return false;
  /* yalnız seçili mahallenin kapı numaraları katmanı */
  if (!(sld.includes('<ogc:PropertyIsEqualTo><ogc:PropertyName>mahalle_adi</ogc:PropertyName>'))) return false;
  const bb = (u.searchParams.get('bbox') || '').split(',').map(Number);
  return bb.length === 4 && (bb[2] - bb[0]) <= 1400;
}
async function passOrCache(req, u) {
  if (!keepTile(u)) return fetch(req);
  return networkFirst(req, TILES, 6000);
}

function withTimeout(p, ms) {
  return new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('timeout')), ms); p.then(v => { clearTimeout(t); res(v); }, err => { clearTimeout(t); rej(err); }); });
}
let putCount = 0;
async function trim(cacheName, max) {
  const c = await caches.open(cacheName);
  const keys = await c.keys();
  if (keys.length > max) { for (const k of keys.slice(0, keys.length - max)) await c.delete(k); }
}
/* önce ağ; ağ yavaşsa ve kopya varsa kopyayı ver, kopya yoksa ağı beklemeye devam et (vazgeçme) */
async function networkFirst(req, cacheName, ms) {
  const cache = await caches.open(cacheName);
  const net = fetch(req).then(res => {
    if (res && (res.ok || res.type === 'opaque')) {
      cache.put(req, res.clone());
      if (cacheName === TILES && ++putCount % 20 === 0) trim(TILES, MAX_TILES);
    }
    return res;
  });
  try {
    return await withTimeout(net, ms);
  } catch (err) {
    const hit = await cache.match(req);
    if (hit) return hit;
    return net; /* kopya yok: ağ cevabını bekle */
  }
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.origin === self.location.origin) { e.respondWith(networkFirst(new Request(req, { cache: 'no-cache' }), SHELL, 5000).catch(() => caches.match(req, { ignoreSearch: true }))); return; }
  if (u.hostname === 'cdnjs.cloudflare.com' || u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open(SHELL).then(c => c.match(req).then(hit => hit || fetch(req).then(res => { c.put(req, res.clone()); return res; })))); return;
  }
  if (u.hostname === 'keos.carsamba.bel.tr' && u.pathname.startsWith('/geoserver/')) { e.respondWith(passOrCache(req, u)); return; }
  if (u.hostname === 'keos.carsamba.bel.tr' && u.pathname.startsWith('/cbsproxy/')) { e.respondWith(networkFirst(req, DATA, 8000)); return; }
});
