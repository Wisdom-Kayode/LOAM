import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { isAppleMobile, isInstalledApp } from '../lib/displayMode'
import { supabase } from '../lib/supabase'

const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
const key = import.meta.env.VITE_WEB_PUSH_PUBLIC_KEY
const isSamsungBrowser = () => /SamsungBrowser\//i.test(navigator.userAgent)
const useRegistrationRelay = import.meta.env.PROD &&
  import.meta.env.VITE_SUPABASE_URL === 'https://cusstwxaugsfixmrwcve.supabase.co'

async function within<T>(request: Promise<T>, message: string, ms = 12000) {
  let timer: number | undefined
  try {
    return await Promise.race([request, new Promise<never>((_, reject) => {
      timer = window.setTimeout(() => reject(new Error(message)), ms)
    })])
  } finally { window.clearTimeout(timer) }
}

async function requestBrowserPermission() {
  let check: number | undefined
  const prompt = Notification.requestPermission()
  const permissionChange = new Promise<NotificationPermission>(resolve => {
    check = window.setInterval(() => {
      if (Notification.permission !== 'default') resolve(Notification.permission)
    }, 250)
  })
  const message = /Android/i.test(navigator.userAgent)
    ? 'No permission response. Open LOAM in the browser you installed it from and allow notifications in its site settings. Then return here and try again.'
    : 'The browser did not confirm permission. Allow notifications in your device or browser settings and try again.'
  try {
    const permission = await within(Promise.race([prompt, permissionChange]), message, 12000)
    if (permission === 'default') throw new Error(message)
  }
  finally { window.clearInterval(check) }
}

async function subscription() {
  const registration = await within(navigator.serviceWorker.getRegistration(), 'LOAM could not reach the browser’s notification worker.', 4000)
  return registration?.pushManager && within(registration.pushManager.getSubscription(), 'The browser did not respond when LOAM checked for an existing subscription.', 4000)
}

async function register(sub: PushSubscription) {
  const message = 'LOAM could not confirm registration for this device. Try again when your connection is stable.'
  const body = {subscription: sub.toJSON(), zone: Intl.DateTimeFormat().resolvedOptions().timeZone}
  if (useRegistrationRelay) {
    const session = await within(Promise.resolve(supabase?.auth.getSession()), 'LOAM could not restore your sign-in for notifications.', 5000)
    const token = session?.data.session?.access_token
    if (!token) throw new Error('Sign in to LOAM to finish enabling notifications.')
    const response = await fetch('/api/push-registration', {
      method: 'POST', cache:'no-store', credentials:'omit', redirect:'error', signal:AbortSignal.timeout(8000),
      headers:{'Content-Type':'application/json', authorization:'Bearer ' + token, apikey:import.meta.env.VITE_SUPABASE_ANON_KEY},
      body:JSON.stringify(body),
    }).catch(() => { throw new Error(message) })
    if (!response.ok || !(await response.json()).registered) throw new Error(message)
    return
  }
  const result = await within(Promise.resolve(supabase?.functions.invoke('post-reminders', {
    body,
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

type PushState = 'off' | 'checking' | 'enabling' | 'registering' | 'disabling' | 'on' | 'error' | 'denied'

export function usePushRegistration(email?: string) {
  const iosBrowser = isAppleMobile() && !isInstalledApp()
  const available = supported() && Boolean(key)
  const [state, setState] = useState<PushState>(() =>
    email && available && !iosBrowser && Notification.permission === 'granted' ? 'checking' : 'off')
  const [error, setError] = useState('')
  const active = useRef(false)
  const running = useRef(false)
  const lastSuccess = useRef(0)
  const readyRegistration = useRef<ServiceWorkerRegistration | null>(null)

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
      // Samsung Internet can prompt as part of creating the subscription.
      const promptWithSubscription = mode === 'enable' && isSamsungBrowser() && Notification.permission === 'default'
      if (mode === 'enable' && Notification.permission === 'default' && !promptWithSubscription) {
        await requestBrowserPermission()
      }
      if (!active.current) return
      if (Notification.permission !== 'granted' && !promptWithSubscription) {
        setState(Notification.permission === 'denied' ? 'denied' : 'off')
        return
      }
      let sub = promptWithSubscription ? null : await subscription()
      if (!sub && mode === 'enable') {
        // A cached, active registration lets the Samsung consent prompt start
        // directly from the tap, before another browser task can consume it.
        if (promptWithSubscription && !readyRegistration.current?.active) {
          readyRegistration.current = await within(navigator.serviceWorker.ready, 'LOAM is still preparing notifications. Try again.')
          throw new Error('Notifications are ready. Tap Try again to continue.')
        }
        const registration = readyRegistration.current?.active ? readyRegistration.current
          : await within(navigator.serviceWorker.ready, 'LOAM is still preparing notifications. Try again shortly.', 6000)
        if (!active.current) return
        sub = await within(registration.pushManager.subscribe({userVisibleOnly:true, applicationServerKey:key}),
          promptWithSubscription
            ? 'Samsung Internet did not finish the notification request. If it shows a permission prompt, choose Allow and try again.'
            : 'The browser did not finish creating a push subscription. Try again.', promptWithSubscription ? 15000 : 8000)
      }
      if (!active.current) return
      if (!sub) { setState('off'); return }
      if (mode === 'enable') setState('registering')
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
    let current = true
    if (email && available && isSamsungBrowser()) {
      void navigator.serviceWorker.ready.then(registration => {
        if (current) readyRegistration.current = registration
      }).catch(() => {})
    }
    function restore() {
      if (!document.hidden && Date.now() - lastSuccess.current >= 60 * 60 * 1000) void run('check')
    }
    restore()
    document.addEventListener('visibilitychange', restore)
    window.addEventListener('online', restore)
    return () => {
      current = false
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
  const busy = push.state === 'enabling' || push.state === 'registering' || push.state === 'disabling'
  return <section className="grid gap-2 my-3">
    <p>Get an alert the day before and when a synced release is due. Releases without a time use 09:00.</p>
    {busy ? <p role="status">{push.state === 'registering' ? 'Registering this device with your LOAM account…'
      : push.state === 'enabling' ? 'Waiting for your browser to enable notifications…' : 'Turning off notifications…'}</p>
      : <button className="loam-primary-button" onClick={push.toggle}>
        {enabled ? 'Turn off notifications on this device' : push.state === 'error' ? 'Try again' : 'Enable notifications'}
      </button>}
    {push.state === 'error' && <p role="alert">{push.error}</p>}
  </section>
}
