const SHELL = 'shell-3', TILES = 'tiles-1';
const files = ['./', 'app.js', 'track.js', 'card.js', 'barlow.woff2', 'leaflet.js', 'leaflet.css', 'manifest.json', 'icon.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(SHELL).then(c => c.addAll(files.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(ks => Promise.all(ks.filter(k => k !== SHELL && k !== TILES).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url), tile = url.hostname === 'tile.openstreetmap.org';
  if (e.request.method !== 'GET' || (!tile && url.origin !== location.origin)) return;
  e.respondWith((async () => {
    const cache = await caches.open(tile ? TILES : SHELL);
    const hit = await cache.match(e.request);
    if (hit) return hit;
    const res = await fetch(e.request);
    if (tile && res.ok) e.waitUntil(cache.put(e.request, res.clone()).then(async () => {
      const keys = await cache.keys();
      if (keys.length > 1500) await Promise.all(keys.slice(0, 300).map(k => cache.delete(k)));
    }));
    return res;
  })());
});
