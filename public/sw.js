const files = /* precache */ []
const cachePrefix = 'loam-offline-' + self.registration.scope + '|'
const cacheName = cachePrefix + '/* version */'

const core = /* core */ []
const optionalSpeech = files.filter(file => file.startsWith('./assets/vosk-') ||
  file.startsWith('./assets/whisper.worker-') || file.startsWith('./assets/ort-wasm-'))
const extras = files.filter(file => !core.includes(file) && !optionalSpeech.includes(file))

async function store(cache, file) {
  const url = new URL(file, self.location.href)
  if (await cache.match(url, {ignoreVary:true})) return
  for (let attempt=0; attempt<2; attempt++) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 20000)
    try {
      const response = await fetch(url, {
        cache: !attempt && file.startsWith('./assets/') ? 'default' : 'reload',
        signal: controller.signal,
      })
      if (!response.ok || (file.endsWith('.js') && !response.headers.get('content-type')?.includes('javascript'))) throw Error('Asset unavailable')
      await cache.put(url, response)
      return
    } catch (error) {
      if (attempt || self.navigator.onLine === false) throw error
      await new Promise(resolve=>setTimeout(resolve,1000))
    } finally { clearTimeout(timer) }
  }
}

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => Promise.all(core.map(file => store(cache,file)))).then(() => self.skipWaiting()))
})

let warming
async function warm() {
  const cache = await caches.open(cacheName)
  const queue = [...extras]
  async function download() {
    while (queue.length && self.navigator.onLine !== false) {
      const file = queue.shift()
      try { await store(cache,file) } catch { /* Retry missing files on the next launch or reconnect. */ }
    }
  }
  await Promise.all([download(),download()])
}
self.addEventListener('message', event => {
  if (event.data !== 'loam-warm') return
  warming = (warming || Promise.resolve()).then(warm)
  const current = warming
  void current.then(clear,clear)
  function clear() { if (warming === current) warming = undefined }
  event.waitUntil(warming)
})

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(
    // Keep one previous build for tabs still editing with older lazy chunks.
    keys.filter((key) => key.startsWith(cachePrefix) && key !== cacheName).slice(0,-1)
      .map((key) => caches.delete(key)),
  )).then(() => self.clients.claim()))
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (new URL(request.url).pathname.startsWith('/api/')) return
  if (new URL(request.url).pathname.startsWith('/_vercel/')) return
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return
  if (optionalSpeech.some(file => new URL(file,self.registration.scope).href === request.url)) {
    event.respondWith(caches.open(cacheName).then(async cache=>{
      const hit=await cache.match(request,{ignoreVary:true})
      if(hit)return hit
      const response=await fetch(request)
      if(response.ok)await cache.put(request,response.clone()).catch(()=>{})
      return response
    }))
    return
  }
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
    const hit = await cache.match(request, { ignoreVary: true })
    if (hit) return hit
    if (request.url.startsWith(new URL('assets/', self.registration.scope).href)) {
      const previous = (await caches.keys()).filter(key => key.startsWith(cachePrefix) && key !== cacheName).pop()
      if (previous) {
        const asset = await (await caches.open(previous)).match(request, {ignoreVary:true})
        if (asset) return asset
      }
    }
    return fetch(request)
  }))
})

self.addEventListener('push', event => {
  const message = event.data?.json() || {}
  event.waitUntil(self.registration.showNotification(message.advance ? 'Tomorrow in LOAM' : 'Your release is due', {
    body: String(message.body || 'Open your calendar to review your release.'),
    icon: new URL('logos/loam-192.png', self.registration.scope).href,
    tag: message.tag,
  }))
})
self.addEventListener('notificationclick', event => {
  event.notification.close()
  event.waitUntil((async () => {
    const url = self.registration.scope + '#calendar'
    const windows = await self.clients.matchAll({type:'window'})
    const open = windows.find(client => client.url.startsWith(self.registration.scope))
    if (!open) return self.clients.openWindow(url)
    await open.focus()
    open.postMessage('loam-open-calendar')
  })())
})

// A reconnect can reach a backgrounded client before its next focus event.
// Credentials and the merge base remain in the signed-in window.
self.addEventListener('sync', event => {
  if (event.tag !== 'loam-account-reconnect') return
  event.waitUntil(self.clients.matchAll({type:'window'}).then(windows => {
    for (const client of windows) client.postMessage('loam-resume-sync')
  }))
})
