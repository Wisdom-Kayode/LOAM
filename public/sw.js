const files = /* precache */ []
const cachePrefix = 'loam-offline-'
const cacheName = cachePrefix + files.filter((file) => file.startsWith('./assets/')).join('|')

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll(files)))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((key) => key.startsWith(cachePrefix) && key !== cacheName)
      .map((key) => caches.delete(key)),
  )).then(() => self.clients.claim()))
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (new URL(request.url).pathname.startsWith('/_vercel/')) return
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return
  event.respondWith(caches.open(cacheName).then(async (cache) => {
    if (request.mode === 'navigate') {
      try {
        return await fetch(request)
      } catch {
        return (await cache.match('./index.html')) || Response.error()
      }
    }
    return (await cache.match(request)) || fetch(request)
  }))
})
