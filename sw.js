// Keeps the app's own files on the device so it opens without a connection.
//
// Network first, cache as a fallback: with a connection you always get the
// latest version; without one, the last copy. Only this site's own files are
// kept. Requests to Supabase and to other sites are never cached, so no
// working-time record is stored here (punches made offline wait in the app's
// own queue, js/offline.js).

const CACHE = 'jornada-shell-v1';
const SHELL = ['./', './index.html', './css/style.css', './js/app.js', './manifest.webmanifest', './icons/icon-192.png'];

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

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok && response.type === 'basic') {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(async () => (await caches.match(request, { ignoreSearch: request.mode === 'navigate' }))
        ?? (request.mode === 'navigate' ? caches.match('./index.html') : Response.error())),
  );
});
