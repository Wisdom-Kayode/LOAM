import { PADI_INPUT_LIMIT, PADI_REPLY_VARIANTS, PADI_REQUEST_SEPARATOR, type PadiRequest } from './padi-turn.ts'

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

export function assistantInput(value: unknown): PadiRequest | undefined {
  const body = objectWithFields(value, ['feature', 'input', 'context', 'linkedIdea', 'hasHistory', 'replyVariant', 'requestKey'])
  if (!body || (body.feature !== 'brainstorm' && body.feature !== 'script') ||
      typeof body.input !== 'string' || body.input.length > PADI_INPUT_LIMIT) return
  const { feature, context, linkedIdea, hasHistory, replyVariant, requestKey } = body
  if (feature === 'script' && (context !== undefined || linkedIdea !== undefined || hasHistory !== undefined || replyVariant !== undefined)) return
  if (context !== undefined && (typeof context !== 'string' ||
      body.input.length + context.length + PADI_REQUEST_SEPARATOR.length > PADI_INPUT_LIMIT)) return
  if (linkedIdea !== undefined && typeof linkedIdea !== 'boolean') return
  if (hasHistory !== undefined && typeof hasHistory !== 'boolean') return
  if (replyVariant !== undefined && (typeof replyVariant !== 'number' ||
      !Number.isInteger(replyVariant) || replyVariant < 0 || replyVariant >= PADI_REPLY_VARIANTS)) return
  if (requestKey !== undefined && (typeof requestKey !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestKey))) return
  // Retain line breaks and tabs, which are useful in prompts with draft text.
  const controlCharacters = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g
  const input = body.input.replace(controlCharacters, '').trim()
  if (input) return { feature, input, context: context?.replace(controlCharacters, '').trim(), linkedIdea, hasHistory, replyVariant, requestKey }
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
