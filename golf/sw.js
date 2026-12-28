/* Golf Stats moved to https://apexfoundryworks.com/golf/. Installed copies of the old app still check
   this file, so it must stay: it replaces their saved copy of the app with the page that saves
   rounds to a file. Network first, with a saved copy so an installed icon still opens offline.
   It never touches localStorage, where the rounds are, and only deletes golf's own old caches. */
const CACHE = 'golf-stats-v30';
const FILES = ['./', 'index.html', 'golf.js', 'manifest.webmanifest', 'icon.png', 'apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('golf-stats-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || !url.pathname.startsWith(new URL('./', location).pathname)) return;
  e.respondWith(fetch(e.request, e.request.mode === 'navigate' ? undefined : { cache: 'no-cache' })
    .catch(async () => (await (await caches.open(CACHE)).match(e.request, { ignoreSearch: true })) || new Response('Offline, and this page is not saved yet.', { status: 503, headers: { 'content-type': 'text/plain' } })));
});
