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
      const url = new URL(request.url)
      const scope = new URL(self.registration.scope)
      // Use the HTML installed with this worker so its hashed scripts are also
      // available. Browsers check for new worker versions on navigation.
      if (url.pathname === scope.pathname && !url.search) {
        const shell = await cache.match('./index.html')
        if (shell) return shell
      }
      // Deep links, query-based auth callbacks and legal pages keep their
      // network behavior. Recover from an interrupted request with the shell.
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), 2500)
      try {
        return await fetch(request, { signal: controller.signal })
      } catch {
        return (await cache.match('./index.html')) || Response.error()
      } finally {
        clearTimeout(timer)
      }
    }
    // Only the build's public static files are stored here. Module requests can
    // carry a different Origin header from precache fetches on Vary: Origin hosts.
    return (await cache.match(request, { ignoreVary: true })) || fetch(request)
  }))
})
