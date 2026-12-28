// Makes the app open and play without a connection.
// Online, the network always wins, so a new deploy shows up on the next launch
// without bumping a version here. Offline (or very slow), the saved copy is used.
const CACHE = 'imposter-app';
// '/' rather than '/index.html': Cloudflare Pages redirects the latter, and
// browsers refuse a redirected response for a page load.
const SHELL = [
  '/', '/styles.css', '/themes/playful.css', '/themes/balanced.css', '/themes/modern.css', '/app.js', '/glass.js', '/words.js', '/manifest.webmanifest',
  '/fonts/host-grotesk.woff', '/fonts/google-sans-flex.woff', '/fonts/bagel-fat-one.woff', '/fonts/gabarito.woff',
  '/icons/icon-192.png', '/icons/icon-512.png', '/icons/apple-touch-icon.png',
];
const NETWORK_WAIT_MS = 3000;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;

  const key = request.mode === 'navigate' ? '/' : url.pathname;
  const network = fetch(request).then(async (res) => {
    if (res.ok && !res.redirected && SHELL.includes(key)) {
      const cache = await caches.open(CACHE);
      await cache.put(key, res.clone());
    }
    return res;
  });
  event.waitUntil(network.catch(() => {}));
  event.respondWith(respond(key, network));
});

async function respond(key, network) {
  const slow = new Promise((resolve) => setTimeout(resolve, NETWORK_WAIT_MS));
  const first = await Promise.race([network.catch(() => undefined), slow]);
  if (first) return first;
  return (await caches.match(key)) || network;
}
