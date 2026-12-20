export function writeVerified(key: string, value: string) {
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
