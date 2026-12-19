const origin = 'https://loam-pearl.vercel.app'
const endpoint = 'https://cusstwxaugsfixmrwcve.supabase.co/functions/v1/home-screen-handoff'

export default async function handler(request, response) {
  response.setHeader('cache-control', 'no-store')
  response.setHeader('x-content-type-options', 'nosniff')
  if (request.headers.origin !== origin) return response.status(403).end()
  if (!['POST', 'DELETE'].includes(request.method)) return response.status(405).end()
  try {
    const headers = { origin }
    const cookie = request.headers.cookie?.match(/(?:^|;\s*)(__Host-loam-home-screen=[a-f0-9]{64})(?:;|$)/)?.[1]
    // A fresh install without a transferred cookie needs no upstream round trip.
    if (!cookie && !request.headers.authorization && request.method === 'POST') return response.status(204).end()
    if (cookie) headers.cookie = cookie
    if (request.headers.authorization) headers.authorization = request.headers.authorization
    const upstream = await fetch(endpoint, {
      method: request.method, headers, redirect: 'error', signal: AbortSignal.timeout(7000),
    })
    // Emit a host-only cookie at LOAM's origin. The upstream gateway can add its own Domain.
    const issued = upstream.headers.getSetCookie().map(value =>
      value.match(/^__Host-loam-home-screen=([a-f0-9]{64}|);/),
    ).find(Boolean)
    if (issued) {
      const value = issued[1]
      response.setHeader('set-cookie', `__Host-loam-home-screen=${value}; Path=/; Max-Age=${value ? 900 : 0}; Secure; HttpOnly; SameSite=Strict`)
    }
    const contentType = upstream.headers.get('content-type')
    if (contentType) response.setHeader('content-type', contentType)
    response.status(upstream.status).end(await upstream.text())
  } catch {
    response.status(503).end()
  }
}
