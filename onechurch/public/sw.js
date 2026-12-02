self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
// Financial records and member photos are never stored in an offline cache.
self.addEventListener('fetch', () => {});
