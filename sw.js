// Keeps a copy of the whole game so it runs without a connection. Online, the
// newest files always win; the copy is only used when the network isn't there.
const CACHE = 'fg19-one';
// The game is one file (tests/offline.test.mjs checks that nothing is missing).
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'icons/192.png', 'icons/512.png', 'icons/icon.svg'];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((all) => Promise.all(all.filter((k) => k === 'fg19').map((k) => caches.delete(k)))).then(() => self.clients.claim())));

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || !url.href.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const saved = () => cache.match(e.request, { ignoreSearch: true });
    try {
      // 'no-cache' asks the server whether the file changed, so old and new files never mix.
      // Give up if it doesn't answer; once it does, a slow connection may take its time.
      const wait = new AbortController(), timer = setTimeout(() => wait.abort(), 8000);
      const res = await fetch(url.href, { cache: 'no-cache', signal: wait.signal });
      clearTimeout(timer);
      if (res.ok) { if (!url.search) e.waitUntil(cache.put(e.request, res.clone())); return res; }
      return (await saved()) || res;
    } catch (err) {
      const copy = await saved();
      if (copy) return copy;
      throw err;
    }
  })());
});
