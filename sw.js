// Keeps the app's own files on the device so it opens without a connection.
//
// Network first, cache as a fallback: with a connection you always get the
// latest version; without one, or when the network takes longer than
// NETWORK_TIMEOUT_MS (a bar's weak Wi-Fi), the last copy. Every file of the
// app is stored at install, so it opens offline even if a screen was never
// visited. Only this site's own files are kept. Requests to Supabase and to
// other sites are never cached, so no working-time record is stored here
// (punches made offline wait in the app's own queue, js/offline.js).

const CACHE = 'jornada-shell-v2';
const NETWORK_TIMEOUT_MS = 4000;
const SHELL = [
  './', './index.html', './manifest.webmanifest', './css/style.css',
  './icons/favicon.svg', './icons/icon-192.png', './icons/apple-touch-icon.png',
  './js/app.js', './js/config.js', './js/corrections.js', './js/errors.js', './js/export.js', './js/format.js',
  './js/i18n.js', './js/ledger.js', './js/libs.js', './js/offline.js', './js/receipts.js', './js/roles.js',
  './js/seed.js', './js/store.js', './js/supabase-store.js', './js/theme.js', './js/timesheet.js',
  './js/vendor/manifest.js', './js/vendor/qrcode-2.0.4.js', './js/vendor/supabase-2.119.2.js',
  './js/views/admin.js', './js/views/common.js', './js/views/corrections.js', './js/views/kiosk.js',
  './js/views/login.js', './js/views/manage.js', './js/views/month.js', './js/views/punch.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

const fromCache = (request) => caches.match(request, { ignoreSearch: request.mode === 'navigate' })
  .then((hit) => hit ?? (request.mode === 'navigate' ? caches.match('./index.html') : undefined));

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  const network = fetch(request).then((response) => {
    if (response.ok && response.type === 'basic') {
      const copy = response.clone();
      caches.open(CACHE).then((cache) => cache.put(request, copy));
    }
    return response;
  });
  event.waitUntil(network.catch(() => {})); // a slow answer still refreshes the cache for next time

  // Whichever comes first: the network, or the cached copy once the network is late. Without a copy, wait.
  const late = new Promise((resolve) => { setTimeout(resolve, NETWORK_TIMEOUT_MS); }).then(() => fromCache(request));
  event.respondWith(
    Promise.race([network, late.then((hit) => hit ?? network)])
      .catch(async () => (await fromCache(request)) ?? Response.error()),
  );
});
