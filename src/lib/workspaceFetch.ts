// Keep authentication and other Supabase calls on their original endpoints.
// After a transport failure, try the same account-scoped request via LOAM.
export function workspaceFetch(project: string): typeof fetch {
  const endpoint = new URL('/rest/v1/loam_workspaces', project)
  let relayUntil = 0
  return async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input), location.href)
    if (url.origin !== endpoint.origin || url.pathname !== endpoint.pathname || input instanceof Request) {
      return fetch(input, init)
    }
    const read = (init?.method ?? 'GET') === 'GET'
    const relay = async () => {
      const response = await fetch('/api/workspace' + url.search, {
        ...init, cache: 'no-store', credentials: 'omit', redirect: 'error',
      })
      if (!response.ok || !response.headers.get('content-type')?.includes('json')) {
        throw new Error('Workspace relay unavailable')
      }
      return response
    }
    if (Date.now() < relayUntil) {
      try { return await relay() }
      catch (error) {
        relayUntil = 0
        if (!read || init?.signal?.aborted) throw error
      }
    }
    const controller = new AbortController()
    const abort = () => controller.abort()
    const signal = init?.signal
    if (signal?.aborted) abort()
    const combined = signal && AbortSignal.any ? AbortSignal.any([signal, controller.signal]) : controller.signal
    if (combined === controller.signal) signal?.addEventListener('abort', abort, {once:true})
    // A write waits for response headers after uploading, so give larger
    // workspaces more time on slow connections.
    const writeSize = typeof init?.body === 'string' ? init.body.length : 0
    const writeTimeout = writeSize >= 256_000 ? 60_000 : 15_000
    const timer = window.setTimeout(abort, read ? 10_000 : writeTimeout)
    try {
      const response = await fetch(input, {...init, cache:'no-store', signal:combined})
      if (response.status < 500) return response
      if (!read) {
        relayUntil = Date.now() + 120000
        return response
      }
    } catch (error) {
      if (signal?.aborted) throw error
      // Never replay an ambiguous write. Re-read the revision on the next pass.
      if (!read) {
        relayUntil = Date.now() + 120000
        throw error
      }
    } finally {
      window.clearTimeout(timer)
      signal?.removeEventListener('abort', abort)
    }
    const fallback = await relay()
    relayUntil = Date.now() + 120000
    return fallback
  }
}
