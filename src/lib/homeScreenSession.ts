import type { Session } from '@supabase/supabase-js'
import { isAppleMobile, isInstalledApp } from './displayMode'
import { supabase } from './supabase'

const endpoint = '/api/home-screen-session'

export function canRestoreHomeScreenSession() {
  return import.meta.env.PROD && isAppleMobile() && isInstalledApp()
}

export async function restoreHomeScreenSession() {
  if (!supabase || !navigator.onLine || !canRestoreHomeScreenSession()) return null
  try {
    const response = await fetch(endpoint, { method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(8000) })
    if (!response.ok) throw new Error('Home Screen session unavailable')
    if (response.status === 204) return null
    const { access_token, refresh_token } = await response.json()
    if (typeof access_token !== 'string' || typeof refresh_token !== 'string') throw new Error()
    const { data } = await supabase.auth.setSession({ access_token, refresh_token })
    if (!data.session) throw new Error()
    return data.session
  } catch {
    // Keep startup retryable. Only a definitive absence should show login.
    throw new Error('Home Screen sign-in interrupted')
  }
}

let preparing: Promise<void> | undefined
let generation = 0
export function pendingHomeScreenSession() { return preparing }
export function prepareHomeScreenSession(session: Session) {
  if (!import.meta.env.PROD || !isAppleMobile() || isInstalledApp()) return
  if (preparing) return preparing
  const version = generation
  preparing = (async () => {
    for (const delay of [0, 500, 2000]) {
      if (delay) await new Promise(resolve => setTimeout(resolve, delay))
      if (!navigator.onLine || version !== generation) break
      try {
        const response = await fetch(endpoint, {
          method: 'POST', cache: 'no-store',
          headers: { authorization: 'Bearer ' + session.access_token },
          signal: AbortSignal.timeout(8000),
        })
        if (response.ok || response.status < 500) break
      } catch { /* Retry transient network errors. */ }
    }
  })().finally(() => { preparing = undefined })
  return preparing
}

export async function clearHomeScreenSession() {
  if (import.meta.env.PROD && isAppleMobile()) {
    generation++
    await preparing
    await fetch(endpoint, { method: 'DELETE', cache: 'no-store', signal: AbortSignal.timeout(3000) }).catch(() => {})
  }
}
