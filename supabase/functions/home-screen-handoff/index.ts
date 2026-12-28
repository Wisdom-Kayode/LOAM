import { createClient } from 'npm:@supabase/supabase-js@2.89.0'
import { requestHasBody } from '../_shared/request-fields.ts'

const origin = 'https://loam-pearl.vercel.app'
const cookie = '__Host-loam-home-screen'
const lifetime = 15 * 60
const url = Deno.env.get('SUPABASE_URL')!
const options = { auth: { persistSession: false, autoRefreshToken: false } }
const auth = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, options)
const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, options)
const table = 'loam_home_screen_handoffs'

async function digest(value: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('')
}

Deno.serve(async request => {
  const headers = new Headers({ 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' })
  const reply = (status: number) => new Response(null, { status, headers })
  const setCookie = (value: string, age: number) => {
    headers.set('set-cookie', `${cookie}=${value}; Path=/; Max-Age=${age}; Secure; HttpOnly; SameSite=Strict`)
  }
  if (request.headers.get('origin') !== origin) return reply(403)
  if (request.method !== 'POST' && request.method !== 'DELETE') return reply(405)
  if (await requestHasBody(request).catch(() => true)) return reply(400)

  const value = request.headers.get('cookie')?.match(/(?:^|;\s*)__Host-loam-home-screen=([a-f0-9]{64})(?:;|$)/)?.[1]
  const bearer = request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1]
  try {
    if (request.method === 'DELETE') {
      if (value) {
        const { error } = await admin.from(table).delete().eq('token_hash', await digest(value))
        if (error) return reply(503)
      }
      setCookie('', 0)
      return reply(204)
    }
    if (bearer) {
      const { data: { user }, error } = await auth.auth.getUser(bearer)
      if (error || !user) return reply(401)
      const { data: verified } = await auth.auth.getClaims(bearer)
      const source = verified?.claims.session_id
      if (typeof source !== 'string' || !user.email_confirmed_at ||
        !user.identities?.some(identity => identity.provider === 'google') ||
        user.factors?.some(factor => factor.status === 'verified')) {
        if (value) await admin.from(table).delete().eq('token_hash', await digest(value))
        setCookie('', 0)
        return reply(204)
      }

      const { data: existing } = value ? await admin.from(table).select('expires_at')
        .eq('token_hash', await digest(value)).eq('session_id', source).maybeSingle() : { data: null }
      if (existing && Date.parse(existing.expires_at) > Date.now() + 6 * 60000) return reply(204)

      const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, '0')).join('')
      const { error: writeError } = await admin.from(table).upsert({
        token_hash: await digest(token),
        session_id: source,
        user_id: user.id,
        expires_at: new Date(Date.now() + lifetime * 1000).toISOString(),
      }, { onConflict: 'session_id' })
      if (writeError) return reply(503)
      setCookie(token, lifetime)
      return reply(204)
    }

    if (!value) return reply(204)
    const { data: id, error } = await admin.rpc('loam_consume_home_screen_handoff', { p_token_hash: await digest(value) })
    if (error) return reply(503)
    setCookie('', 0)
    if (!id) return reply(204)

    const { data: { user } } = await admin.auth.admin.getUserById(id)
    if (!user?.email || !user.email_confirmed_at || user.banned_until && Date.parse(user.banned_until) > Date.now() ||
      user.factors?.some(factor => factor.status === 'verified')) return reply(204)
    // Generate an internal exchange token. No email is sent.
    const link = await admin.auth.admin.generateLink({ type: 'magiclink', email: user.email })
    if (link.error || link.data.user.id !== id) return reply(503)
    const exchange = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, options)
    const result = await exchange.auth.verifyOtp({ type: 'magiclink', token_hash: link.data.properties.hashed_token })
    if (result.error || result.data.user?.id !== id || !result.data.session) return reply(503)
    headers.set('content-type', 'application/json')
    const { access_token, refresh_token } = result.data.session
    return new Response(JSON.stringify({ access_token, refresh_token }), { headers })
  } catch {
    return reply(503)
  }
})
