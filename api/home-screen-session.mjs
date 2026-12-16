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
    if (cookie) headers.cookie = cookie
    if (request.headers.authorization) headers.authorization = request.headers.authorization
    const upstream = await fetch(endpoint, {
      method: request.method, headers, redirect: 'error', signal: AbortSignal.timeout(7000),
    })
    const setCookie = upstream.headers.get('set-cookie')
    if (setCookie) response.setHeader('set-cookie', setCookie)
    const contentType = upstream.headers.get('content-type')
    if (contentType) response.setHeader('content-type', contentType)
    response.status(upstream.status).end(await upstream.text())
  } catch {
    response.status(503).end()
  }
}
