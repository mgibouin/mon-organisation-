const CACHE = 'mon-carnet-2026-v11';
const ASSETS = ['./','./index.html','./joy-sync.js?v=1','./manifest.webmanifest?v=3','./apple-touch-icon-joy-v3.png','./apple-touch-icon.png','./joy-favicon-v3.png','./joy-app-192-v3.png','./joy-app-512-v3.png','./joy-icon.svg?v=2'];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('mon-carnet-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if(request.method !== 'GET' || !request.url.startsWith(self.registration.scope) || request.url.startsWith(new URL('chef/',self.registration.scope).href)) return;
  if(request.mode === 'navigate') {
    event.respondWith(fetch(request).then(response => {
      if(response.ok) {
        const copy = response.clone();
        event.waitUntil(caches.open(CACHE).then(c => c.put('./index.html',copy)));
      }
      return response;
    }).catch(() => caches.match('./index.html')));
    return;
  }
  event.respondWith(caches.match(request).then(cached => cached || fetch(request)));
});
