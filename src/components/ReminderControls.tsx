import { useEffect, useState } from 'react'
import { isAppleMobile, isInstalledApp } from '../lib/displayMode'
import { supabase } from '../lib/supabase'

const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
async function subscription() {
  const registration = await navigator.serviceWorker.getRegistration()
  return registration?.pushManager?.getSubscription()
}
async function register(sub:PushSubscription) {
  const result = await supabase?.functions.invoke('post-reminders',{body:{
    subscription:sub.toJSON(), zone:Intl.DateTimeFormat().resolvedOptions().timeZone,
  }})
  if (!result?.data?.registered || result.error) throw Error('Push registration failed')
}

export function useRestorePushRegistration(email?: string) {
  useEffect(() => {
    if (!email || !supported() || (isAppleMobile() && !isInstalledApp())) return
    let active = true
    let checking = false
    let lastSuccess = 0
    async function restore() {
      if (document.hidden || Notification.permission !== 'granted' || checking ||
          Date.now() - lastSuccess < 60 * 60 * 1000) return
      checking = true
      try {
        const sub = await subscription()
        if (active && sub && Notification.permission === 'granted') {
          await register(sub)
          lastSuccess = Date.now()
        }
      } catch { /* Retry when the app returns to the foreground or reconnects. */ }
      finally { checking = false }
    }
    void restore()
    document.addEventListener('visibilitychange', restore)
    window.addEventListener('online', restore)
    return () => {
      active = false
      document.removeEventListener('visibilitychange', restore)
      window.removeEventListener('online', restore)
    }
  }, [email])
}
export async function disconnectPush() {
  if (!supported()) return
  const sub = await subscription().catch(()=>null)
  if (!sub) return
  if (!await sub.unsubscribe()) throw Error('Unsubscribe failed')
  await supabase?.functions.invoke('post-reminders',{body:{remove:sub.endpoint}}).catch(()=>{})
}

export function ReminderControls({signedIn, manage = false, onEnabled}:{
  signedIn:boolean
  manage?:boolean
  onEnabled?:()=>void
}) {
  const [state,setState] = useState<'verifying'|'off'|'busy'|'on'|'error'|'denied'>(() =>
    signedIn && supported() && Notification.permission === 'granted' ? 'verifying' : 'off')
  const iosBrowser = isAppleMobile() && !isInstalledApp()
  useEffect(()=>{
    if (!signedIn || iosBrowser || !supported() || Notification.permission !== 'granted') return
    let live=true
    subscription().then(async sub=>{
      if (!live) return
      if (!sub) { setState('off'); return }
      await register(sub)
      if(live) { setState('on'); onEnabled?.() }
    }).catch(()=>{if(live)setState('error')})
    return ()=>{live=false}
  },[signedIn,iosBrowser,onEnabled])
  async function toggle() {
    setState('busy')
    try {
      if(state==='on') { await disconnectPush(); setState('off'); return }
      if(await Notification.requestPermission()!=='granted'){setState('denied');return}
      const registration=await navigator.serviceWorker.getRegistration()
      const key=import.meta.env.VITE_WEB_PUSH_PUBLIC_KEY
      if(!registration?.active || !key) throw Error()
      const sub=await registration.pushManager.getSubscription() ??
        await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key})
      await register(sub)
      setState('on')
      onEnabled?.()
    } catch { setState('error') }
  }
  if (!signedIn) return <p>Sign in to receive notifications when LOAM is closed.</p>
  if (iosBrowser) return <p>On iPhone, add LOAM to your Home Screen, open it there and tap the bell to enable notifications.</p>
  if (!supported() || !import.meta.env.VITE_WEB_PUSH_PUBLIC_KEY) return <p>Device notifications are unavailable. Your reminders are listed in LOAM.</p>
  if (Notification.permission==='denied' || state==='denied') return <p>Allow notifications for LOAM in your device or browser settings, then reopen the bell.</p>
  if (state==='verifying') return null
  if (state==='on' && !manage) return onEnabled ? null : <p>Notifications are on for this device.</p>
  return <section className="grid gap-2 my-3">
    <p>Get an alert the day before and when a synced release is due. Releases without a time use 09:00.</p>
    <button className="loam-primary-button" disabled={state==='busy'} onClick={toggle}>
      {state==='on'?'Turn off notifications on this device':state==='busy'?'Checking notifications…':'Enable notifications'}
    </button>
    {state==='error' && <p role="alert">Couldn’t confirm notifications. Check your connection and try again.</p>}
  </section>
}
