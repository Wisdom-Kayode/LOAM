const files = /* precache */ []
const cachePrefix = 'loam-offline-' + self.registration.scope + '|'
const cacheName = cachePrefix + '/* version */'

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll(files.map((file) => new Request(new URL(file, self.location.href), { cache: 'reload' })))))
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
    // Only the build's public static files are stored here. Module requests can
    // carry a different Origin header from precache fetches on Vary: Origin hosts.
    return (await cache.match(request, { ignoreVary: true })) || fetch(request)
  }))
})
