import assert from 'node:assert/strict'

Deno.test('Padi routes each turn and accounts for provider attempts', async test => {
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
  const validReply = {
    content: [{ type: 'text', text: 'Try a workshop sketch.' }],
    usage: { input_tokens: 24, output_tokens: 8 },
  }
  let upstream: unknown = validReply
  let admission = 'ok'
  const upstreamStatuses: number[] = []
  const owner = '4e981f01-7ca5-4707-820f-22abf8e97b90'
  const reservations: Array<Record<string, unknown>> = []
  const settlements: Array<Record<string, unknown>> = []
  const providerCalls: Array<{ max_tokens: number; messages: Array<{ content: string }> }> = []
  try {
    for (const [key, value] of Object.entries(environment)) Deno.env.set(key, value)
    Deno.serve = ((handler: typeof handle) => { handle = handler }) as typeof Deno.serve
    globalThis.fetch = async (input, init) => {
      const request = new Request(input, init)
      const url = new URL(request.url)
      if (url.origin === 'https://api.anthropic.com' && url.pathname === '/v1/messages') {
        providerCalls.push(await request.json())
        return Response.json(upstream, { status: upstreamStatuses.shift() ?? 200 })
      }
      assert.equal(url.origin, environment.SUPABASE_URL)
      switch (url.pathname) {
        case '/auth/v1/user':
          return Response.json({ id: owner, role: 'authenticated' })
        case '/rest/v1/rpc/loam_reserve_ai':
          reservations.push(await request.json())
          return Response.json(admission)
        case '/rest/v1/rpc/loam_finish_ai':
          settlements.push(await request.json())
          return Response.json(null)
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
    const send = (body: Record<string, unknown>, authenticated = true) => handle(new Request(environment.SUPABASE_URL + '/functions/v1/ai-chat', {
      method: 'POST',
      headers: { ...(authenticated ? { authorization: 'Bearer fixture' } : {}), 'content-type': 'application/json' },
      body: JSON.stringify({ feature: 'brainstorm', ...body }),
    }))

    await test.step('greetings and unclear inputs use zero provider calls or ledger writes', async () => {
      Deno.env.set('AI_ENABLED', 'false')
      const check = async (body: Record<string, unknown>, expected: string | RegExp) => {
        const reply = await send(body)
        assert.equal(reply.status, 200)
        const { text } = await reply.json()
        if (typeof expected === 'string') assert.equal(text, expected)
        else assert.match(text, expected)
      }
      await check({ input: 'HI!!!', replyVariant: 0 }, 'Hey! What’s on your mind?')
      await check({ input: 'Hey,', replyVariant: 1 }, 'Hi there! What can I help with?')
      await check({ input: 'Hi', linkedIdea: true, hasHistory: false, replyVariant: 0 }, 'Hey! What would you like to do with this idea?')
      await check({ input: 'Hello, Padi! 👋', linkedIdea: true, hasHistory: true, replyVariant: 0 }, 'Hey! Feel like picking this back up, or is something else on your mind?')
      await check({ input: 'hi', linkedIdea: true, hasHistory: true, replyVariant: 2 }, 'Hey! Where would you like to take this idea next?')
      for (const body of [
        { input: 'I', linkedIdea: true, hasHistory: true },
        { input: 'J.' },
        { input: 'm' },
        { input: 'ORGSNDAZ', linkedIdea: true, hasHistory: true },
        { input: 'O R G S N D A Z', context: 'Idea title: Camera bag\nAssistant: Old script.' },
        { input: 'I', requestKey: crypto.randomUUID(), context: 'Idea title: Camera bag\nAssistant: Old script.' },
        { input: 'Idea title: Camera bag\nAssistant: Old script.\nRequest: I' },
        { input: 'Idea title: Camera bag\n…end of a long old script.\nRequest: orgsndaz' },
      ]) {
        await check(body, /^(I’m not sure what you meant|Can you give me|Could you tell me)/)
      }
      await check({ input: 'Idea title: Camera bag\nAssistant: Old script.\nRequest: hi' }, /picking this back up|work on today|take this idea next/)
      assert.equal((await send({ input: 'hi' }, false)).status, 401)
      assert.equal(providerCalls.length, 0)
      assert.equal(reservations.length, 0)
      assert.equal(settlements.length, 0)
    })
    Deno.env.set('AI_ENABLED', 'true')

    await test.step('a greeting with a request uses the provider, and only the new message sets reply length', async () => {
      const requestKey = crypto.randomUUID()
      const success = await send({
        input: 'I need help drafting a hook.',
        context: 'Assistant: I can write a detailed tutorial.',
        requestKey,
      })
      assert.equal(success.status, 200)
      assert.equal((await success.json()).text, 'Try a workshop sketch.')
      assert.equal(providerCalls[0].max_tokens, 384)
      assert.match(providerCalls[0].messages[0].content, /Request: I need help drafting a hook/)
      assert.equal(reservations[0].p_request_key, requestKey)
      assert.equal(settlements[0].p_tokens, 32)

      assert.equal((await send({ input: 'Write a detailed step-by-step tutorial.' })).status, 200)
      assert.equal(providerCalls[1].max_tokens, 768)
      assert.equal((await send({ input: 'Could you give me a longer version?' })).status, 200)
      assert.equal(providerCalls[2].max_tokens, 768)
      assert.equal((await send({ feature: 'script', input: 'A workshop idea' })).status, 200)
      assert.equal(providerCalls[3].max_tokens, 768)
    })

    await test.step('quota, replay and invalid fields are rejected before a provider call', async () => {
      admission = 'tokens'
      const limited = await send({ input: 'Help with a workshop idea.' })
      assert.equal(limited.status, 429)
      assert.equal((await limited.json()).reason, 'token_limit')
      admission = 'duplicate'
      assert.equal((await send({ input: 'Help with a workshop idea.' })).status, 409)
      admission = 'budget'
      const budget = await send({ input: 'Help with a workshop idea.' })
      assert.equal(budget.status, 503)
      assert.equal((await budget.json()).reason, 'global_budget')
      admission = 'ok'
      const reservationCount = reservations.length
      assert.equal((await send({ input: 'Hi!', role: 'admin', owner_id: 'another-user' })).status, 400)
      assert.equal((await send({ input: 'I', hasHistory: 'yes' })).status, 400)
      assert.equal((await send({ input: 'hi', replyVariant: 9 })).status, 400)
      assert.equal((await send({ input: 'A request', context: 'x'.repeat(4000) })).status, 400)
      assert.equal(reservations.length, reservationCount)
      assert.equal(providerCalls.length, 4)
    })

    await test.step('two attempts are reserved and settlement includes the uncertain retry', async () => {
      upstreamStatuses.push(503, 200)
      assert.equal((await send({ input: 'A workshop idea' })).status, 200)
      const admitted = reservations.at(-1)!
      const settled = settlements.at(-1)!
      assert.equal(settled.p_tokens, Number(admitted.p_tokens) / 2 + 32)
      assert.equal(providerCalls.length, 6)

      upstream = { content: [], usage: {} }
      assert.equal((await send({ input: 'A workshop idea' })).status, 502)
      assert.equal(settlements.at(-1)?.p_tokens, Number(reservations.at(-1)?.p_tokens) / 2)
      assert.ok([...reservations, ...settlements].every(rpc => rpc.p_user === owner))
    })
  } finally {
    Deno.serve = serve
    globalThis.fetch = fetch
    for (const [key, value] of previous) {
      if (value === undefined) Deno.env.delete(key)
      else Deno.env.set(key, value)
    }
  }
})
