import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { isAppleMobile, isInstalledApp } from '../lib/displayMode'
import { supabase } from '../lib/supabase'
import { PadiLoading } from './PadiLoading'

const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
const key = import.meta.env.VITE_WEB_PUSH_PUBLIC_KEY
const useRegistrationRelay = import.meta.env.PROD &&
  import.meta.env.VITE_SUPABASE_URL === 'https://cusstwxaugsfixmrwcve.supabase.co'

class NotificationFeedback extends Error {}

async function within<T>(request: Promise<T>, message: string, ms = 12000) {
  let timer: number | undefined
  try {
    return await Promise.race([request, new Promise<never>((_, reject) => {
      timer = window.setTimeout(() => reject(new NotificationFeedback(message)), ms)
    })])
  } finally { window.clearTimeout(timer) }
}

const samsung = () => /SamsungBrowser/i.test(navigator.userAgent)
class UnansweredPermission extends NotificationFeedback {}

function pushOptions() {
  // Pass the public VAPID key as bytes for browsers without string-key support.
  const raw = key.replace(/-/g, '+').replace(/_/g, '/')
  return {userVisibleOnly:true, applicationServerKey:Uint8Array.from(atob(raw), c => c.charCodeAt(0))}
}

async function requestBrowserPermission() {
  let check: number | undefined
  const prompt = new Promise<NotificationPermission>((resolve, reject) => {
    // Some browser versions only complete the callback.
    Notification.requestPermission(resolve)?.then(resolve, reject)
  })
  const permissionChange = new Promise<NotificationPermission>(resolve => {
    check = window.setInterval(() => {
      if (Notification.permission !== 'default') resolve(Notification.permission)
    }, 250)
  })
  const message = samsung() ? 'Tap Connect push to request a device subscription directly.' : /Android/i.test(navigator.userAgent)
    ? 'The browser did not confirm notification permission. If it is already allowed in settings, this browser has not enabled push for LOAM.'
    : 'The browser did not confirm permission. Allow notifications in your device or browser settings and try again.'
  const existingPushPermission = /SamsungBrowser\//i.test(navigator.userAgent)
    ? navigator.serviceWorker.getRegistration().then(async registration => {
      const push = registration?.pushManager
      return (await push?.permissionState?.(pushOptions())) === 'granted'
    }).catch(() => false)
    : Promise.resolve(false)
  // Some browsers expose an existing Push grant even while the notification
  // prompt is unanswered. subscribe() still enforces the browser's permission.
  const pushGrant = new Promise<NotificationPermission>(resolve => {
    void existingPushPermission.then(granted => { if (granted) resolve('granted') })
  })
  try {
    const promptResult = prompt.then(async result =>
      result === 'default' && await existingPushPermission ? 'granted' : result)
    const permission = await within(Promise.race([promptResult, permissionChange, pushGrant]), message, samsung() ? 5000 : 12000)
    if (permission === 'default') throw new NotificationFeedback(message)
    return permission
  }
  catch (error) {
    if (samsung() && error instanceof Error && error.message === message) throw new UnansweredPermission(message)
    throw error
  } finally { window.clearInterval(check) }
}

async function subscription() {
  const registration = await within(navigator.serviceWorker.getRegistration(), 'LOAM could not reach the browser’s notification worker.', 4000)
  if (!registration?.active || !registration.pushManager) return undefined
  return within(registration.pushManager.getSubscription(), 'The browser did not respond when LOAM checked for an existing subscription.', 4000)
}

async function register(sub: PushSubscription) {
  const message = 'LOAM could not confirm registration for this device. Try again when your connection is stable.'
  const body = {subscription: sub.toJSON(), zone: Intl.DateTimeFormat().resolvedOptions().timeZone}
  if (useRegistrationRelay) {
    const session = await within(Promise.resolve(supabase?.auth.getSession()), 'LOAM could not restore your sign-in for notifications.', 5000)
    const token = session?.data.session?.access_token
    if (!token) throw new NotificationFeedback('Sign in to LOAM to finish enabling notifications.')
    const response = await fetch('/api/push-registration', {
      method: 'POST', cache:'no-store', credentials:'omit', redirect:'error', signal:AbortSignal.timeout(8000),
      headers:{'Content-Type':'application/json', authorization:'Bearer ' + token, apikey:import.meta.env.VITE_SUPABASE_ANON_KEY},
      body:JSON.stringify(body),
    }).catch(() => { throw new NotificationFeedback(message) })
    if (!response.ok || !(await response.json()).registered) throw new NotificationFeedback(message)
    return
  }
  const result = await within(Promise.resolve(supabase?.functions.invoke('post-reminders', {
    body,
    timeout: 10000,
  })), message)
  if (!result?.data?.registered || result.error) throw new NotificationFeedback(message)
}

export async function disconnectPush() {
  if (!supported()) return
  const sub = await subscription().catch(() => null)
  if (!sub) return
  if (!await within(sub.unsubscribe(), 'The browser did not finish turning notifications off.')) throw new NotificationFeedback('Could not unsubscribe this device.')
  await within(Promise.resolve(supabase?.functions.invoke('post-reminders', {body: {remove: sub.endpoint}, timeout: 8000})),
    'LOAM did not confirm removal.', 9000).catch(() => {})
}

type PushState = 'connect' | 'off' | 'checking' | 'enabling' | 'registering' | 'disabling' | 'on' | 'error' | 'denied'

function savedRegistration(account: string, enabled?: boolean): boolean {
  const key = account + ':push-confirmed'
  try {
    if (enabled === true) localStorage.setItem(key, 'yes')
    if (enabled === false) localStorage.removeItem(key)
    return localStorage.getItem(key) === 'yes'
  } catch { return false }
}

export function usePushRegistration(account: string, email?: string) {
  const iosBrowser = isAppleMobile() && !isInstalledApp()
  const available = supported() && Boolean(key)
  const confirmed = useRef(Boolean(available && !iosBrowser && Notification.permission !== 'denied' && savedRegistration(account)))
  const [state, setState] = useState<PushState>(() => confirmed.current ? 'on'
    : email && available && !iosBrowser && Notification.permission === 'granted' ? 'checking' : 'off')
  const [error, setError] = useState('')
  const worker = useRef<ServiceWorkerRegistration | null>(null)
  const active = useRef(false)
  const running = useRef(false)
  const lastSuccess = useRef(0)

  function updateRegistration(enabled: boolean) {
    confirmed.current = enabled
    savedRegistration(account, enabled)
  }

  async function run(mode: 'check' | 'enable' | 'disable') {
    if (running.current || !email || !available || iosBrowser) return
    running.current = true
    if (mode !== 'check') setState(mode === 'enable' ? 'enabling' : 'disabling')
    try {
      if (mode === 'disable') {
        await disconnectPush()
        updateRegistration(false)
        lastSuccess.current = 0
        if (active.current) setState('off')
        return
      }
      if (Notification.permission === 'denied') { updateRegistration(false); setState('denied'); return }
      const connect = mode === 'enable' && state === 'connect' && samsung()
      let sub: PushSubscription | null | undefined
      if (connect) {
        // Keep transient activation. Do not queue behind a stalled permission request.
        const ready = worker.current ?? await within(navigator.serviceWorker.ready, 'Notification worker unavailable.', 4000)
        sub = await within(ready.pushManager.subscribe(pushOptions()),
          'Samsung Internet did not return a push subscription. No reminder can reach this browser yet.', 15000)
      } else {
        if (mode === 'enable' && Notification.permission === 'default') {
          const permission = await requestBrowserPermission()
          if (permission !== 'granted') { setState(permission === 'denied' ? 'denied' : 'off'); return }
        } else if (Notification.permission !== 'granted' && !samsung()) {
          updateRegistration(false)
          setState('off')
          return
        }
        if (!active.current || String(Notification.permission) === 'denied') { setState('denied'); return }
        sub = await subscription()
        if (sub === undefined && mode === 'check' && confirmed.current) return
        if (!sub && mode === 'enable') {
          const ready = await within(navigator.serviceWorker.ready, 'LOAM is still preparing notifications. Try again shortly.', 6000)
          if (!active.current) return
          sub = await within(ready.pushManager.subscribe(pushOptions()),
            'The browser did not finish creating a push subscription. Try again.', 12000)
        }
      }
      if (!active.current) return
      if (!sub) { updateRegistration(false); setState('off'); return }
      if (mode === 'enable') setState('registering')
      await register(sub)
      lastSuccess.current = Date.now()
      if (active.current) { updateRegistration(true); setState('on') }
    } catch (failure) {
      if (active.current) {
        if (mode === 'check' && confirmed.current) return
        setError(failure instanceof NotificationFeedback ? failure.message : 'Could not change notification settings. Check your connection and try again.')
        setState(failure instanceof UnansweredPermission ? 'connect' : 'error')
      }
    } finally { running.current = false }
  }

  useEffect(() => {
    active.current = true
    if (available && samsung()) void navigator.serviceWorker.ready.then(r => { worker.current = r }).catch(() => {})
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
  }, [account, email, available, iosBrowser])

  return {state, error, available, iosBrowser, toggle: () => run(state === 'on' ? 'disable' : 'enable')}
}

export const PushRegistrationContext = createContext<ReturnType<typeof usePushRegistration> | null>(null)

export function ReminderControls({signedIn, manage = false, onEnabled}:{
  signedIn:boolean
  manage?:boolean
  onEnabled?:()=>void
}) {
  const push = useContext(PushRegistrationContext)
  const [testStatus, setTestStatus] = useState('')
  async function testNotification() {
    setTestStatus('Asking Samsung Internet to show a test…')
    try {
      const registration = await within(navigator.serviceWorker.ready, 'Notification worker unavailable.', 4000)
      await within(registration.showNotification('LOAM notification test', {
        body: 'Samsung Internet can display notifications from LOAM.',
        tag: 'loam-local-notification-test',
      }), 'The browser did not finish showing the test.', 4000)
      setTestStatus('Samsung Internet accepted the test. Check for “LOAM notification test” in your notification panel.')
    } catch {
      setTestStatus('Samsung Internet could not show the test notification. Check whether Android allows notifications for Samsung Internet and LOAM.')
    }
  }
  const enabled = push?.state === 'on'
  useEffect(() => {
    if (enabled) onEnabled?.()
  }, [enabled, onEnabled])
  if (!signedIn) return <p>Sign in to receive notifications when LOAM is closed.</p>
  if (push?.iosBrowser) return <p>On iPhone, add LOAM to your Home Screen, open it there and tap the bell to enable notifications.</p>
  if (!push?.available) return <p>Device notifications are unavailable. Your reminders are listed in LOAM.</p>
  if (Notification.permission === 'denied' || push.state === 'denied') return <p>Allow notifications for LOAM in your device or browser settings, then reopen the bell.</p>
  if (push.state === 'checking') return <PadiLoading row label="Checking this device’s notifications…" />
  if (enabled && !manage) return onEnabled ? null : <p>Notifications are on for this device.</p>
  const busy = push.state === 'enabling' || push.state === 'registering' || push.state === 'disabling'
  return <section className="grid gap-2 my-3">
    <p>Get an alert the day before and when a synced release is due. Releases without a time use 09:00.</p>
    {busy ? <p role="status">{push.state === 'registering' ? 'Registering this device with your LOAM account…'
      : push.state === 'enabling' ? 'Waiting for your browser to enable notifications…' : 'Turning off notifications…'}</p>
      : <button className="loam-primary-button" onClick={push.toggle}>
        {enabled ? 'Turn off notifications on this device' : push.state === 'connect' ? 'Connect push' : push.state === 'error' ? 'Try again' : 'Enable notifications'}
      </button>}
    {(push.state === 'error' || push.state === 'connect') && <p role="alert">{push.error}</p>}
    {enabled && manage && samsung() && <>
      <button type="button" className="loam-inverse-button" onClick={() => void testNotification()}>Test notification on this device</button>
      {testStatus && <p role="status">{testStatus}</p>}
    </>}
  </section>
}
