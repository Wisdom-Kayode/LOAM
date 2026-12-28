import { reportFailure } from './recovery'
import { assistantFeedback, friendlyError } from './feedback'
import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js'
import { supabase } from './supabase'
import { PADI_INPUT_LIMIT, type PadiRequest } from '../../supabase/functions/_shared/padi-turn'

class AssistantFeedbackError extends Error {}

async function performAiRequest(body: PadiRequest, signal?: AbortSignal) {
  if (!supabase) throw new AssistantFeedbackError('AI is unavailable on this installation.')
  if (body.input.length > PADI_INPUT_LIMIT) throw new AssistantFeedbackError('Shorten your request to 4,000 characters.')
  const { data: { session } } = await supabase.auth.getSession()
  signal?.throwIfAborted()
  if (!session) throw new AssistantFeedbackError('Sign in to use the AI helper.')

  let result = await supabase.functions.invoke<{ text: string }>('ai-chat', { body, timeout: 35000, signal })
  if (result.error instanceof FunctionsHttpError && result.error.context.status === 401) {
    signal?.throwIfAborted()
    const refreshed = await supabase.auth.refreshSession()
    signal?.throwIfAborted()
    if (refreshed.data.session) result = await supabase.functions.invoke('ai-chat', { body, timeout: 35000, signal })
    if (!refreshed.data.session || (result.error instanceof FunctionsHttpError && result.error.context.status === 401)) {
      await supabase.auth.signOut({ scope: 'local' })
      throw new AssistantFeedbackError('Your session expired. Sign in again.')
    }
  }
  if (result.error instanceof FunctionsFetchError) {
    throw new AssistantFeedbackError('AI is unavailable. Check your connection or try again later.')
  }
  if (result.error instanceof FunctionsHttpError) {
    const response = result.error.context
    if (response.status === 404) throw new AssistantFeedbackError('AI is unavailable on this installation. Try again later.')
    if (response.status === 409) {
      throw new AssistantFeedbackError('Padi already received this message. Wait for the reply or try again if it doesn’t appear.')
    }
    if (response.status === 429 || response.status === 503) {
      const detail = await response.json().catch(() => null)
      if (detail?.reason === 'global_budget') {
        throw new AssistantFeedbackError('Padi has reached LOAM’s daily usage limit. Your draft is still here. Try again after midnight UTC.')
      }
      if (response.status === 503) throw new AssistantFeedbackError('Loam AI is resting. Try again later.')
      if (typeof detail?.reset_at === 'string' && Number.isFinite(Date.parse(detail.reset_at))) {
        const reset = new Date(detail.reset_at).toLocaleString()
        if (detail.reason === 'token_limit') {
          throw new AssistantFeedbackError('You’ve reached your daily Padi token limit. Your draft is still here. Try again after ' + reset + '.')
        }
        throw new AssistantFeedbackError('Daily AI limit reached. Requests reset ' + reset + '.')
      }
      throw new AssistantFeedbackError('Too many requests. Try again in a minute.')
    }
  }
  if (result.error || typeof result.data?.text !== 'string' || !result.data.text.trim()) {
    throw new AssistantFeedbackError('AI could not respond. Try again.')
  }
  return result.data.text
}

// Never automatically replay an AI POST: the server may already have billed it.
let inFlight = false
export async function requestAi(request: Omit<PadiRequest, 'requestKey'>, signal?: AbortSignal) {
  if (!navigator.onLine) throw new AssistantFeedbackError('You are offline. Your input is still here. Connect to the internet and try again.')
  if (inFlight) throw new AssistantFeedbackError('Your assistant is already working. Wait for the current response, then try again.')
  inFlight = true
  assistantFeedback('thinking')
  const controller = new AbortController()
  const abort = () => controller.abort()
  const timer = setTimeout(abort, 40000)
  signal?.addEventListener('abort', abort, { once: true })
  try {
    const stopped = new Promise<never>((_, reject) => {
      controller.signal.addEventListener('abort', () => reject(new DOMException('Request stopped', 'AbortError')), { once: true })
    })
    if (signal?.aborted) abort()
    const body = { ...request, requestKey: crypto.randomUUID() }
    const text = await Promise.race([performAiRequest(body, controller.signal), stopped])
    assistantFeedback('responding')
    return text
  } catch (error) {
    reportFailure('assistant-request', error)
    assistantFeedback('error')
    throw new AssistantFeedbackError(error instanceof AssistantFeedbackError ? error.message : friendlyError(error, 'Your AI assistant could not respond right now. Your input is still here. Please try again.'))
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', abort)
    inFlight = false
  }
}
