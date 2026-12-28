import assert from 'node:assert/strict'

Deno.test('ai-chat returns a valid upstream response and rejects an invalid one', async () => {
  const environment = {
    SUPABASE_URL: 'https://fixture.invalid',
    SUPABASE_ANON_KEY: 'fixture-public',
    SUPABASE_SERVICE_ROLE_KEY: 'fixture-service',
    AI_ENABLED: 'true',
    GLOBAL_DAILY_BUDGET_USD: '1',
    ANTHROPIC_API_KEY: 'fixture-provider',
  }
  const previous = Object.keys(environment).map(key => [key, Deno.env.get(key)] as const)
  const serve = Deno.serve
  const fetch = globalThis.fetch
  let handle!: (request: Request) => Promise<Response>
  let upstream: unknown = {
    content: [{ type: 'text', text: 'Try a workshop sketch.' }],
    usage: { input_tokens: 24, output_tokens: 8 },
  }
  const owner = '4e981f01-7ca5-4707-820f-22abf8e97b90'
  const rpcOwners: string[] = []
  try {
    for (const [key, value] of Object.entries(environment)) Deno.env.set(key, value)
    Deno.serve = ((handler: typeof handle) => { handle = handler }) as typeof Deno.serve
    globalThis.fetch = async (input, init) => {
      const request = new Request(input, init)
      const url = new URL(request.url)
      if (url.origin === 'https://api.anthropic.com' && url.pathname === '/v1/messages') return Response.json(upstream)
      assert.equal(url.origin, environment.SUPABASE_URL)
      switch (url.pathname) {
        case '/auth/v1/user':
          return Response.json({ id: owner, role: 'authenticated' })
        case '/rest/v1/rpc/loam_reserve_ai':
        case '/rest/v1/rpc/loam_finish_ai':
          rpcOwners.push((await request.json()).p_user)
          return Response.json(url.pathname.endsWith('reserve_ai') ? 'ok' : null)
        case '/rest/v1/profiles':
          return Response.json([{ plan: 'free' }])
        case '/rest/v1/ai_usage_daily':
          return Response.json([])
        case '/rest/v1/plan_limits':
          return Response.json([{ plan: 'free', haiku_daily: 10, sonnet_daily: 2 }])
        default:
          assert.fail('Unexpected fixture route ' + url.pathname)
      }
    }
    await import('../supabase/functions/ai-chat/index.ts')
    const send = () => handle(new Request(environment.SUPABASE_URL + '/functions/v1/ai-chat', {
      method: 'POST',
      headers: { authorization: 'Bearer fixture', 'content-type': 'application/json' },
      body: JSON.stringify({ feature: 'brainstorm', input: 'A workshop idea' }),
    }))

    const success = await send()
    assert.equal(success.status, 200)
    assert.equal((await success.json()).text, 'Try a workshop sketch.')
    upstream = { content: [], usage: {} }
    assert.equal((await send()).status, 502)
    assert.deepEqual(rpcOwners, [owner, owner, owner, owner])
  } finally {
    Deno.serve = serve
    globalThis.fetch = fetch
    for (const [key, value] of previous) {
      if (value === undefined) Deno.env.delete(key)
      else Deno.env.set(key, value)
    }
  }
})
