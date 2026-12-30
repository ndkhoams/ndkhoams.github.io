// Bump the cache version whenever the shell changes.
const CACHE_NAME = 'tvplay-v718';
const assets = [
  './', './index.html', './manifest.json?v=8',
  './css/app.min.css?v=718',
  './js/tv.min.js?v=718', './icons/icon-192.png', './icons/icon-512.png',
  './icons/apple-touch-icon.png', './icons/favicon.png'
].map(path => new URL(path, self.location.href).href);

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME)
    .then(cache => cache.addAll(assets.map(url => new Request(url, {cache: 'reload'}))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => /^tvplay-v\d+$/.test(key) && key !== CACHE_NAME)
    .map(key => caches.delete(key))
  )).then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || req.headers.has('range') || !assets.includes(req.url)) return;
  event.respondWith(caches.open(CACHE_NAME).then(cache => cache.match(req))
    .then(hit => hit || fetch(req)));
});
