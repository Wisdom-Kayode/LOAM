// Run with node --env-file=.env.local scripts/check-live-functions.mjs
// No credentials or user data are sent. Never issue a real DELETE here.
import assert from 'node:assert/strict'

const origin = 'https://loam-pearl.vercel.app'
const project = new URL(process.env.VITE_SUPABASE_URL)
for (const [name, method] of [['ai-chat', 'POST'], ['delete-account', 'DELETE']]) {
  const url = new URL('/functions/v1/' + name, project)
  const preflight = (site) => fetch(url, {
    method: 'OPTIONS',
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
    headers: {
      origin: site,
      'access-control-request-method': method,
      'access-control-request-headers': 'authorization,apikey,content-type,x-client-info',
    },
  })
  const response = await preflight(origin)
  assert.equal(response.status, 204, name)
  assert.equal(response.headers.get('access-control-allow-origin'), origin)
  assert.ok(response.headers.get('access-control-allow-methods')?.split(/,\s*/).includes(method))
  const denied = await preflight('https://example.invalid')
  assert.equal(denied.status, 403)
  assert.equal(denied.headers.get('access-control-allow-origin'), null)
  console.log(name, 'production preflight and untrusted origin rejection passed')
}
