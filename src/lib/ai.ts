import { assistantFeedback, friendlyError } from './feedback'
import { FunctionsHttpError } from '@supabase/supabase-js'
import { supabase } from './supabase'

async function performAiRequest(feature: 'brainstorm' | 'script', input: string, signal?: AbortSignal) {
  if (!supabase) throw new Error('AI is unavailable on this installation.')
  if (input.length > 4000) throw new Error('Shorten your request to 4,000 characters.')
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) throw new Error('Sign in to use the AI helper.')

  const body = { feature, input }
  let result = await supabase.functions.invoke<{ text: string }>('ai-chat', { body, timeout: 35000, signal })
  if (result.error instanceof FunctionsHttpError && result.error.context.status === 401) {
    const refreshed = await supabase.auth.refreshSession()
    if (refreshed.data.session) result = await supabase.functions.invoke('ai-chat', { body, timeout: 35000, signal })
    if (!refreshed.data.session || (result.error instanceof FunctionsHttpError && result.error.context.status === 401)) {
      await supabase.auth.signOut({ scope: 'local' })
      throw new Error('Your session expired. Sign in again.')
    }
  }
  if (result.error instanceof FunctionsHttpError) {
    const response = result.error.context
    if (response.status === 429) {
      const detail = await response.json().catch(() => null)
      if (typeof detail?.reset_at === 'string') {
        const reset = new Date(detail.reset_at).toLocaleString()
        throw new Error('Daily AI limit reached. Requests reset ' + reset + '.')
      }
      throw new Error('Too many requests. Try again in a minute.')
    }
    if (response.status === 503) throw new Error('Loam AI is resting. Try again later.')
  }
  if (result.error || typeof result.data?.text !== 'string' || !result.data.text.trim()) {
    throw new Error('AI could not respond. Try again.')
  }
  return result.data.text
}

// Never automatically replay an AI POST: the server may already have billed it.
let inFlight = false
export async function requestAi(feature: 'brainstorm' | 'script', input: string, signal?: AbortSignal) {
  if (!navigator.onLine) throw new Error('You are offline. Your input is still here. Connect to the internet and try again.')
  if (inFlight) throw new Error('Your assistant is already working. Wait for the current response, then try again.')
  inFlight = true
  assistantFeedback('thinking')
  try {
    const text = await performAiRequest(feature, input, signal)
    assistantFeedback('responding')
    return text
  } catch (error) {
    assistantFeedback('error')
    const safe = error instanceof Error && /^(Shorten your request|Sign in|Your session expired|Daily AI limit|Too many requests|Loam AI is resting|AI is unavailable)/.test(error.message)
    throw new Error(safe ? error.message : friendlyError(error, 'Your AI assistant could not respond right now. Your input is still here. Please try again.'))
  } finally { inFlight = false }
}
