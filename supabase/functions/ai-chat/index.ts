import { createClient } from 'npm:@supabase/supabase-js@2.89.0'
import { z } from 'npm:zod@3.25.76'
import { assistantInput } from '../_shared/request-fields.ts'
import { ANTHROPIC_VERSION, features, models, costMicroUsd, padiOutputLimit } from '../_shared/ai-config.ts'
import { padiQuickReply, PADI_REPLY_VARIANTS, PADI_REQUEST_SEPARATOR } from '../_shared/padi-turn.ts'

const env = (name: string) => Deno.env.get(name) ?? ''

Deno.serve(async (request) => {
  const requestId = crypto.randomUUID()
  const origin = request.headers.get('origin')
  const headers = new Headers({
    'cache-control': 'no-store',
    'content-type': 'application/json',
    'x-content-type-options': 'nosniff',
    vary: 'Origin',
  })
  const reply = (status: number, body: Record<string, unknown>) => {
    console.info(JSON.stringify({ request_id: requestId, status }))
    return new Response(JSON.stringify({ ...body, request_id: requestId }), { status, headers })
  }
  if (origin !== null) {
    const allowed = Deno.env.get('ALLOWED_ORIGINS') ?? 'https://loam-pearl.vercel.app'
    if (origin === 'null' || !allowed.split(',').some((value) => value.trim() === origin)) {
      return reply(403, { message: 'Origin denied.' })
    }
    headers.set('access-control-allow-origin', origin)
    headers.set('access-control-allow-headers', 'authorization, apikey, content-type, x-client-info')
    headers.set('access-control-allow-methods', 'POST, OPTIONS')
    headers.set('access-control-expose-headers', 'Retry-After')
  }
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers })
  if (request.method !== 'POST') return reply(405, { message: 'Use POST.' })
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return reply(415, { message: 'Use JSON.' })
  }
  const token = request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1]
  if (!token) return reply(401, { message: 'Sign in again.' })

  try {
    const url = env('SUPABASE_URL')
    const options = { auth: { persistSession: false, autoRefreshToken: false } }
    const auth = createClient(url, env('SUPABASE_ANON_KEY'), options)
    const { data: { user }, error: authError } = await auth.auth.getUser(token)
    if (authError || !user) return reply(401, { message: 'Sign in again.' })

    if (Number(request.headers.get('content-length')) > 16384) return reply(413, { message: 'Input is too large.' })
    const reader = request.body?.getReader()
    const decoder = new TextDecoder()
    let length = 0
    let raw = ''
    if (reader) {
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        length += value.byteLength
        if (length > 16384) {
          await reader.cancel()
          return reply(413, { message: 'Input is too large.' })
        }
        raw += decoder.decode(value, { stream: true })
      }
      raw += decoder.decode()
    }

    let body: unknown
    try {
      body = JSON.parse(raw)
    } catch {
      return reply(400, { message: 'Invalid JSON.' })
    }
    const parsed = assistantInput(body)
    if (!parsed) return reply(400, { message: 'Invalid feature or input.' })

    const { feature, input, context, requestKey } = parsed
    const fallbackVariant = Number.parseInt((requestKey ?? requestId).slice(-1), 16) % PADI_REPLY_VARIANTS
    const quickReply = padiQuickReply(parsed, fallbackVariant)
    if (quickReply) return reply(200, { feature, text: quickReply })

    const budget = Math.floor(Number(env('GLOBAL_DAILY_BUDGET_USD')) * 1_000_000)
    const key = (env('ANTHROPIC_API_KEY').trim() || env('LOAM_PLATFORM_CHAT').trim())
      .replace(/^(?:ANTHROPIC_API_KEY\s*=\s*|Bearer\s+)/i, '').replace(/^(['"])(.*)\1$/, '$2').trim()
    if (env('AI_ENABLED') !== 'true' || !key || !Number.isSafeInteger(budget) || budget <= 0) {
      return reply(503, { message: 'Loam AI is resting. Try again later.' })
    }

    const config = features[feature]
    const outputLimit = padiOutputLimit(feature, input)
    const prompt = context ? context + PADI_REQUEST_SEPARATOR + input : input
    const escaped = prompt.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    const upstreamBody = JSON.stringify({
      model: models[config.tier],
      system: config.system,
      max_tokens: outputLimit,
      messages: [{ role: 'user', content: '<user_input>' + escaped + '</user_input>' }],
    })
    // Reserve both attempts using the serialized input size plus message overhead.
    const inputAllowance = new TextEncoder().encode(upstreamBody).length + 512
    const attemptTokens = inputAllowance + outputLimit
    const attemptCost = costMicroUsd(config.tier, inputAllowance, outputLimit)
    const admin = createClient(url, env('SUPABASE_SERVICE_ROLE_KEY'), options)
    const { data: admission, error } = await admin.rpc('loam_reserve_ai', {
      p_id: requestId, p_user: user.id, p_feature: feature, p_tier: config.tier,
      p_cost: attemptCost * 2, p_budget: budget, p_tokens: attemptTokens * 2,
      p_request_key: requestKey ?? null,
    })
    if (error) throw error
    if (admission === 'burst') {
      headers.set('retry-after', '60')
      return reply(429, { message: 'Too many requests. Try again in a minute.' })
    }
    if (admission === 'duplicate') return reply(409, { message: 'This request was already submitted.' })
    if (admission === 'daily' || admission === 'tokens') {
      const reset = new Date()
      reset.setUTCHours(24, 0, 0, 0)
      return reply(429, {
        reason: admission === 'tokens' ? 'token_limit' : 'request_limit',
        remaining: 0, reset_at: reset.toISOString(),
      })
    }
    if (admission === 'budget') return reply(503, { reason: 'global_budget' })
    if (admission !== 'ok') return reply(503, { message: 'Loam AI is resting for today.' })

    let attempts = 0
    let rejected = false
    let result: { text: string; inputTokens: number; outputTokens: number } | undefined
    try {
      while (attempts < 2) {
        attempts++
        const response = await fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST', redirect: 'error', signal: AbortSignal.timeout(30_000),
          headers: { 'x-api-key': key, 'anthropic-version': ANTHROPIC_VERSION, 'content-type': 'application/json' },
          body: upstreamBody,
        })
        if (!response.ok) {
          rejected = [401, 403].includes(response.status)
          console.warn(JSON.stringify({ request_id: requestId, upstream_status: response.status }))
          await response.body?.cancel()
          if (attempts === 1 && (response.status === 429 || response.status >= 500)) {
            await new Promise((resolve) => setTimeout(resolve, 350))
            continue
          }
          break
        }
        const upstream = z.object({
          content: z.array(z.object({ type: z.string(), text: z.string().optional() })),
          usage: z.object({ input_tokens: z.number().int().nonnegative(), output_tokens: z.number().int().nonnegative() }),
        }).parse(await response.json())
        result = {
          text: upstream.content.filter((block) => block.type === 'text').map((block) => block.text ?? '').join('\n'),
          inputTokens: upstream.usage.input_tokens,
          outputTokens: upstream.usage.output_tokens,
        }
        break
      }
    } catch {
      // Upstream messages can contain sensitive data. Only log the response status.
    }

    const { error: finishError } = await admin.rpc('loam_finish_ai', {
      p_id: requestId, p_user: user.id,
      p_in: result?.inputTokens ?? null, p_out: result?.outputTokens ?? null,
      p_tokens: (attempts - 1) * attemptTokens + (result
        ? result.inputTokens + result.outputTokens : rejected ? 0 : attemptTokens),
      p_cost: (attempts - 1) * attemptCost + (result
        ? costMicroUsd(config.tier, result.inputTokens, result.outputTokens)
        : rejected ? 0 : attemptCost),
    })
    if (finishError) throw finishError
    if (rejected) return reply(503, { message: 'Loam AI is temporarily unavailable.' })
    if (!result?.text.trim()) return reply(502, { message: 'Loam AI could not respond. Try again later.' })

    const day = new Date().toISOString().slice(0, 10)
    const [profile, usage] = await Promise.all([
      admin.from('profiles').select('plan').eq('id', user.id).maybeSingle(),
      admin.from('ai_usage_daily').select('tier,request_count').eq('user_id', user.id).eq('day', day),
    ])
    if (profile.error || usage.error) throw new Error('Usage lookup failed')
    const { data: plans, error: planError } = await admin.from('plan_limits')
      .select('plan,haiku_daily,sonnet_daily').in('plan', [...new Set([profile.data?.plan ?? 'free', 'free'])])
    if (planError) throw planError
    const plan = plans.find((row) => row.plan === profile.data?.plan) ?? plans.find((row) => row.plan === 'free')
    return reply(200, {
      text: result.text, feature,
      remaining: {
        haiku: Math.max(0, (plan?.haiku_daily ?? 0) - (usage.data.find((row) => row.tier === 'haiku')?.request_count ?? 0)),
        sonnet: Math.max(0, (plan?.sonnet_daily ?? 0) - (usage.data.find((row) => row.tier === 'sonnet')?.request_count ?? 0)),
      },
    })
  } catch {
    return reply(503, { message: 'Loam AI is temporarily unavailable.' })
  }
})
