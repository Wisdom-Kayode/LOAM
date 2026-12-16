export function writeVerified(key: string, value: string) {
  localStorage.setItem(key, value)
  if (localStorage.getItem(key) !== value) throw new Error('Storage verification failed')
  if (/:(editing-draft|ai-composer)(:|$)/.test(key)) window.dispatchEvent(new Event('loam-workspace-change'))
}

// Only predefined categories go to the console. Exceptions can contain account
// identifiers, callback URLs, provider messages and the user's draft text.
export function reportFailure(area: string, error?: unknown) {
  const type = error instanceof TypeError ? 'type' : error instanceof SyntaxError ? 'syntax'
    : error instanceof DOMException ? 'browser' : 'operation'
  console.error('[LOAM]', area, type, navigator.onLine ? 'online' : 'offline')
}
