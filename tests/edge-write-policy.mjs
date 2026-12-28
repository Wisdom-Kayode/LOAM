import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { runInNewContext } from 'node:vm'
import { assistantInput, reminderInput, requestHasBody } from '../supabase/functions/_shared/request-fields.ts'

const origin = 'https://loam-pearl.vercel.app'
const normalAccount = { id: 'isolated-fixture', role: 'authenticated', plan: 'free' }
const auth = { getUser: async () => ({ data: { user: normalAccount } }) }
const stopWrite = () => assert.fail('Invalid input reached a write')
const env = { ALLOWED_ORIGINS: origin, AI_ENABLED: 'true', ANTHROPIC_API_KEY: 'fixture', GLOBAL_DAILY_BUDGET_USD: '1' }
function loadHandler(name) {
  let handler
  const source = readFileSync('supabase/functions/' + name + '/index.ts', 'utf8').replace(/^import .*\r?\n/gm, '')
  runInNewContext(stripTypeScriptTypes(source, { mode: 'transform' }), {
    Deno: { env: { get: key => env[key] ?? '' }, serve: fn => { handler = fn } },
    createClient: () => ({ auth, from: stopWrite, rpc: stopWrite }),
    fetch: stopWrite, Headers, Response, TextDecoder, Intl, crypto,
    console: { info() {}, error() {} },
    assistantInput, reminderInput, requestHasBody,
  })
  return handler
}
const subscription = { endpoint: 'https://fcm.googleapis.com/fixture', expirationTime: null,
  keys: { auth: 'a'.repeat(22), p256dh: 'b'.repeat(87) } }
assert.equal(reminderInput({ subscription, zone: 'UTC' }).kind, 'register')
assert.equal(assistantInput({ feature: 'brainstorm', input: ' Fixture ' }).input, 'Fixture')
for (const [name, method, body] of [
  ['ai-chat', 'POST', { feature: 'brainstorm', input: 'Fixture', role: 'fixture' }],
  ['post-reminders', 'POST', { subscription, zone: 'UTC', owner_id: 'fixture' }],
  ['post-reminders', 'POST', { subscription: { ...subscription, isAdmin: true }, zone: 'UTC' }],
  ['post-reminders', 'POST', { remove: subscription.endpoint, plan: 'fixture' }],
  ['home-screen-handoff', 'POST', { userId: 'fixture' }],
  ['home-screen-handoff', 'DELETE', { role: 'fixture' }],
  ['delete-account', 'DELETE', { userId: 'fixture' }],
]) {
  const response = await loadHandler(name)(new Request(origin + '/fixture', {
    method, headers: { origin, authorization: 'Bearer fixture', 'content-type': 'application/json' },
    body: JSON.stringify(body),
  }))
  assert.equal(response.status, 400, name)
}
assert.deepEqual(normalAccount, { id: 'isolated-fixture', role: 'authenticated', plan: 'free' })
console.log('All four Edge handlers rejected extra privileged fields without a write')
