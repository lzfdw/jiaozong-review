/* 教综备考 · 离线缓存 */
const CACHE_NAME = 'xsjz-jiaozong-v13';
const APP_SHELL = [
  './',
  './index.html',
  './assets/style.css',
  './assets/app.js',
  './data/knowledge.js',
  './data/papers.js',
  './data/papers-pedagogy.js',
  './data/papers-vet.js',
  './data/bank/module-2.js',
  './data/bank/module-2-hard.js',
  './data/bank/module-3a.js',
  './data/bank/module-3b.js',
  './data/bank/module-3-hard.js',
  './data/bank/module-4.js',
  './data/bank/module-5.js',
  './data/bank/module-6.js',
  './data/bank/real-exams.js',
  './data/bank/real-exams-2.js',
  './manifest.webmanifest',
  './icon.svg'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(function (cache) { return cache.addAll(APP_SHELL); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys()
      .then(function (keys) {
        return Promise.all(keys.filter(function (key) { return key !== CACHE_NAME; }).map(function (key) { return caches.delete(key); }));
      })
      .then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then(function (response) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(function (cache) { cache.put('./index.html', copy); });
          return response;
        })
        .catch(function () { return caches.match('./index.html'); })
    );
    return;
  }

  event.respondWith(
    caches.match(request).then(function (cached) {
      const network = fetch(request)
        .then(function (response) {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then(function (cache) { cache.put(request, copy); });
          }
          return response;
        })
        .catch(function () { return cached; });
      return cached || network;
    })
  );
});
