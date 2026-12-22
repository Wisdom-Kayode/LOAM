// WebKit can store an ASCII JSON string in one byte per character. A single
// typographic quote otherwise doubles the cost of every embedded recording.
// JSON escapes keep existing readers and cloud data fully compatible.
export function storageJson(value: string) {
  if (value.length < 256_000 || !/[^\x00-\x7f]/.test(value)) return value
  const escaped = value.replace(/[^\x00-\x7f]/g, char =>
    '\\u' + char.charCodeAt(0).toString(16).padStart(4, '0'))
  // WebKit may retain a wide backing string even after replacement.
  return escaped.length < 2 * value.length ? atob(btoa(escaped)) : value
}

export function writeVerified(key: string, value: string) {
  if (/:(ideas|chat_sessions|editing-draft)(:|$)/.test(key)) value = storageJson(value)
  localStorage.setItem(key, value)
  if (localStorage.getItem(key) !== value) throw new Error('Storage verification failed')
  if (/:(editing-draft|ai-composer)(:|$)/.test(key)) window.dispatchEvent(new Event('loam-workspace-change'))
}

// A saved idea and its autosave can contain the same recording or attachment.
// Reclaim only the current draft on quota errors, within one synchronous task.
export function saveIdeasWithDraft(key: string, value: string, draftKey: string, ideaId: string) {
  try { writeVerified(key, value); return }
  catch (error) {
    if (!(error instanceof DOMException) || error.name !== 'QuotaExceededError') throw error
    const draft = localStorage.getItem(draftKey)
    if (!draft || JSON.parse(draft)?.id !== ideaId) throw error
    localStorage.removeItem(draftKey)
    try { writeVerified(key, value) }
    catch (retryError) {
      writeVerified(draftKey, draft)
      throw retryError
    }
  }
}

// Only predefined categories go to the console. Exceptions can contain account
// identifiers, callback URLs, provider messages and the user's draft text.
export function reportFailure(area: string, error?: unknown) {
  const type = error instanceof TypeError ? 'type' : error instanceof SyntaxError ? 'syntax'
    : error instanceof DOMException ? 'browser' : 'operation'
  console.error('[LOAM]', area, type, navigator.onLine ? 'online' : 'offline')
}
