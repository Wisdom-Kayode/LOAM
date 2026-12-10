export type AssistantState = 'idle' | 'greeting' | 'listening' | 'thinking' | 'responding' | 'success' | 'error' | 'offline'
export function assistantFeedback(state: AssistantState) {
  window.dispatchEvent(new CustomEvent('loam-assistant-state', { detail: state }))
}
export function friendlyError(error: unknown, fallback = 'Something went wrong. Your input is still here. Please try again.') {
  if (!navigator.onLine) return 'You are offline. Your input is still here. Connect to the internet and try again.'
  if (error instanceof DOMException && error.name === 'AbortError') return 'This is taking longer than expected. Your input is still here. Please try again.'
  return fallback
}
