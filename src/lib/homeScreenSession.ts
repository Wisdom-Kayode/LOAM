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
    if (!response.ok || response.status === 204) return null
    const { access_token, refresh_token } = await response.json()
    if (typeof access_token !== 'string' || typeof refresh_token !== 'string') return null
    const { data } = await supabase.auth.setSession({ access_token, refresh_token })
    return data.session
  } catch {
    return null
  }
}

export function prepareHomeScreenSession(session: Session) {
  if (!import.meta.env.PROD || !isAppleMobile() || isInstalledApp()) return
  return fetch(endpoint, {
    method: 'POST', cache: 'no-store',
    headers: { authorization: `Bearer ${session.access_token}` },
    signal: AbortSignal.timeout(8000),
  }).catch(() => {})
}

export async function clearHomeScreenSession() {
  if (import.meta.env.PROD && isAppleMobile()) {
    await fetch(endpoint, { method: 'DELETE', cache: 'no-store', signal: AbortSignal.timeout(3000) }).catch(() => {})
  }
}
