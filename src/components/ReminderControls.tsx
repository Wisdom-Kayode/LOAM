import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { isAppleMobile, isInstalledApp } from '../lib/displayMode'
import { supabase } from '../lib/supabase'

const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
const key = import.meta.env.VITE_WEB_PUSH_PUBLIC_KEY

async function within<T>(request: Promise<T>, message: string, ms = 12000) {
  let timer: number | undefined
  try {
    return await Promise.race([request, new Promise<never>((_, reject) => {
      timer = window.setTimeout(() => reject(new Error(message)), ms)
    })])
  } finally { window.clearTimeout(timer) }
}

async function subscription() {
  const registration = await within(navigator.serviceWorker.getRegistration(), 'Notification setup could not reach the app worker.')
  return registration?.pushManager && within(registration.pushManager.getSubscription(), 'The browser did not confirm this device’s subscription.')
}

async function register(sub: PushSubscription) {
  const message = 'LOAM could not confirm registration for this device. Try again when your connection is stable.'
  const result = await within(Promise.resolve(supabase?.functions.invoke('post-reminders', {
    body: {subscription: sub.toJSON(), zone: Intl.DateTimeFormat().resolvedOptions().timeZone},
    timeout: 10000,
  })), message)
  if (!result?.data?.registered || result.error) throw new Error(message)
}

export async function disconnectPush() {
  if (!supported()) return
  const sub = await subscription().catch(() => null)
  if (!sub) return
  if (!await within(sub.unsubscribe(), 'The browser did not finish turning notifications off.')) throw new Error('Could not unsubscribe this device.')
  await within(Promise.resolve(supabase?.functions.invoke('post-reminders', {body: {remove: sub.endpoint}, timeout: 8000})),
    'LOAM did not confirm removal.', 9000).catch(() => {})
}

type PushState = 'off' | 'checking' | 'enabling' | 'disabling' | 'on' | 'error' | 'denied'

export function usePushRegistration(email?: string) {
  const iosBrowser = isAppleMobile() && !isInstalledApp()
  const available = supported() && Boolean(key)
  const [state, setState] = useState<PushState>(() =>
    email && available && !iosBrowser && Notification.permission === 'granted' ? 'checking' : 'off')
  const [error, setError] = useState('')
  const active = useRef(false)
  const running = useRef(false)
  const lastSuccess = useRef(0)

  async function run(mode: 'check' | 'enable' | 'disable') {
    if (running.current || !email || !available || iosBrowser) return
    running.current = true
    if (mode !== 'check') setState(mode === 'enable' ? 'enabling' : 'disabling')
    try {
      if (mode === 'disable') {
        await disconnectPush()
        lastSuccess.current = 0
        if (active.current) setState('off')
        return
      }
      if (mode === 'enable' && Notification.permission === 'default') {
        await within(Notification.requestPermission(), 'Respond to the browser’s notification prompt and try again.', 30000)
      }
      if (!active.current) return
      if (Notification.permission !== 'granted') {
        setState(Notification.permission === 'denied' ? 'denied' : 'off')
        return
      }
      let sub = await subscription()
      if (!sub && mode === 'enable') {
        const registration = await within(navigator.serviceWorker.ready, 'LOAM is still preparing notifications. Try again shortly.', 6000)
        if (!active.current) return
        sub = await within(registration.pushManager.subscribe({userVisibleOnly:true, applicationServerKey:key}),
          'The browser could not connect to its push service. Try again.')
      }
      if (!active.current) return
      if (!sub) { setState('off'); return }
      await register(sub)
      lastSuccess.current = Date.now()
      if (active.current) setState('on')
    } catch (failure) {
      if (active.current) {
        setError(failure instanceof Error ? failure.message : 'Could not enable notifications. Try again.')
        setState('error')
      }
    } finally { running.current = false }
  }

  useEffect(() => {
    active.current = true
    function restore() {
      if (!document.hidden && Date.now() - lastSuccess.current >= 60 * 60 * 1000) void run('check')
    }
    restore()
    document.addEventListener('visibilitychange', restore)
    window.addEventListener('online', restore)
    return () => {
      active.current = false
      document.removeEventListener('visibilitychange', restore)
      window.removeEventListener('online', restore)
    }
  }, [email, available, iosBrowser])

  return {state, error, available, iosBrowser, toggle: () => run(state === 'on' ? 'disable' : 'enable')}
}

export const PushRegistrationContext = createContext<ReturnType<typeof usePushRegistration> | null>(null)

export function ReminderControls({signedIn, manage = false, onEnabled}:{
  signedIn:boolean
  manage?:boolean
  onEnabled?:()=>void
}) {
  const push = useContext(PushRegistrationContext)
  const enabled = push?.state === 'on'
  useEffect(() => {
    if (enabled) onEnabled?.()
  }, [enabled, onEnabled])
  if (!signedIn) return <p>Sign in to receive notifications when LOAM is closed.</p>
  if (push?.iosBrowser) return <p>On iPhone, add LOAM to your Home Screen, open it there and tap the bell to enable notifications.</p>
  if (!push?.available) return <p>Device notifications are unavailable. Your reminders are listed in LOAM.</p>
  if (Notification.permission === 'denied' || push.state === 'denied') return <p>Allow notifications for LOAM in your device or browser settings, then reopen the bell.</p>
  if (push.state === 'checking') return null
  if (enabled && !manage) return onEnabled ? null : <p>Notifications are on for this device.</p>
  const busy = push.state === 'enabling' || push.state === 'disabling'
  return <section className="grid gap-2 my-3">
    <p>Get an alert the day before and when a synced release is due. Releases without a time use 09:00.</p>
    {busy ? <p role="status">{push.state === 'enabling' ? 'Enabling notifications. You can close this panel.' : 'Turning off notifications…'}</p>
      : <button className="loam-primary-button" onClick={push.toggle}>
        {enabled ? 'Turn off notifications on this device' : push.state === 'error' ? 'Try again' : 'Enable notifications'}
      </button>}
    {push.state === 'error' && <p role="alert">{push.error}</p>}
  </section>
}
