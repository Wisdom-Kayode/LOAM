import { createClient } from 'npm:@supabase/supabase-js@2.89.0'
import { requestHasBody } from '../_shared/request-fields.ts'

Deno.serve(async (request) => {
  const origin = request.headers.get('origin')
  const headers = new Headers({
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    vary: 'Origin',
  })
  const reply = (status: number) => new Response(null, { status, headers })
  if (origin !== null) {
    const allowed = (Deno.env.get('ALLOWED_ORIGINS') ?? 'https://loam-pearl.vercel.app').split(',').map((value) => value.trim())
    if (origin === 'null' || !allowed.includes(origin)) return reply(403)
    headers.set('access-control-allow-origin', origin)
    headers.set('access-control-allow-headers', 'authorization, apikey, content-type, x-client-info')
    headers.set('access-control-allow-methods', 'DELETE, OPTIONS')
  }
  if (request.method === 'OPTIONS') return reply(204)
  if (request.method !== 'DELETE') return reply(405)
  if (await requestHasBody(request).catch(() => true)) return reply(400)

  const token = request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1]
  if (!token) return reply(401)

  try {
    const url = Deno.env.get('SUPABASE_URL')!
    const options = { auth: { persistSession: false, autoRefreshToken: false } }
    const auth = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, options)
    const { data: { user }, error: authError } = await auth.auth.getUser(token)
    if (authError || !user) return reply(401)

    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, options)
    const { data: admitted, error: rateError } = await admin.rpc('loam_limit_account_deletion', { p_user: user.id })
    if (rateError) return reply(503)
    if (!admitted) {
      headers.set('retry-after', '60')
      return reply(429)
    }

    const { error } = await admin.auth.admin.deleteUser(user.id)
    return error ? reply(503) : reply(204)
  } catch {
    return reply(503)
  }
})
