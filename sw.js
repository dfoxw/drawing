/* Service worker: lets the app open without internet once it has been visited. */
'use strict';

var CACHE = 'draw-color-v1';

self.addEventListener('install', function () { self.skipWaiting(); });

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (names) {
      return Promise.all(names.filter(function (n) { return n !== CACHE; }).map(function (n) { return caches.delete(n); }));
    }).then(function () { return self.clients.claim(); })
  );
});

// The page sends the list of files it loaded; keep a copy of each.
self.addEventListener('message', function (event) {
  var files = event.data && event.data.keep;
  if (!Array.isArray(files)) return;
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return Promise.all(files.map(function (url) {
        return cache.add(url).catch(function () { /* skip a file that fails */ });
      }));
    })
  );
});

// Fresh from the network when there is one, so updates show up straight away.
// From the saved copy when there is not.
self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(
    fetch(request).then(function (response) {
      if (response.ok) {
        var copy = response.clone();
        caches.open(CACHE).then(function (cache) { cache.put(request, copy); });
      }
      return response;
    }).catch(function () {
      return caches.match(request, { ignoreSearch: true }).then(function (saved) {
        return saved || caches.match('index.html', { ignoreSearch: true });
      });
    })
  );
});
