export function objectWithFields(value: unknown, fields: readonly string[]): Record<string, unknown> | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return
  const record = value as Record<string, unknown>
  if (Object.keys(record).every(key => fields.includes(key))) return record
}

export async function requestHasBody(request: Request) {
  const reader = request.body?.getReader()
  if (!reader) return false
  try {
    return !(await reader.read()).done
  } finally {
    void reader.cancel().catch(() => {})
  }
}

export function assistantInput(value: unknown) {
  const body = objectWithFields(value, ['feature', 'input'])
  if (!body || (body.feature !== 'brainstorm' && body.feature !== 'script') ||
      typeof body.input !== 'string' || body.input.length > 4000) return
  // Retain line breaks and tabs, which are useful in prompts with draft text.
  const input = body.input.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '').trim()
  if (input) return { feature: body.feature, input } as { feature: 'brainstorm' | 'script'; input: string }
}

export function reminderInput(value: unknown) {
  const removal = objectWithFields(value, ['remove'])
  if (typeof removal?.remove === 'string' && removal.remove.length <= 1500) {
    return { kind: 'remove' as const, endpoint: removal.remove }
  }
  const body = objectWithFields(value, ['subscription', 'zone'])
  const subscription = objectWithFields(body?.subscription, ['endpoint', 'expirationTime', 'keys'])
  const keys = objectWithFields(subscription?.keys, ['auth', 'p256dh'])
  const { endpoint } = subscription ?? {}
  if (typeof body?.zone !== 'string' || typeof endpoint !== 'string' || endpoint.length > 1500 ||
      typeof keys?.auth !== 'string' || !/^[\w-]{22}$/.test(keys.auth) ||
      typeof keys?.p256dh !== 'string' || !/^[\w-]{87}$/.test(keys.p256dh)) return
  return { kind: 'register' as const, zone: body.zone, endpoint,
    keys: { auth: keys.auth, p256dh: keys.p256dh } }
}
