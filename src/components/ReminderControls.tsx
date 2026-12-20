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
  const [state,setState] = useState<'off'|'busy'|'on'|'error'|'denied'>('off')
  const iosBrowser = isAppleMobile() && !isInstalledApp()
  useEffect(()=>{
    if (!signedIn || !supported() || Notification.permission !== 'granted') return
    let live=true
    subscription().then(async sub=>{
      if (!live || !sub) return
      if (manage) { setState('on'); return }
      setState('busy')
      await register(sub)
      if(live) { setState('on'); onEnabled?.() }
    }).catch(()=>{if(live)setState('error')})
    return ()=>{live=false}
  },[signedIn,manage,onEnabled])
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
  if (state==='on' && !manage) return onEnabled ? null : <p>Notifications are on for this device.</p>
  return <section className="grid gap-2 my-3">
    <p>Get an alert the day before and when a synced post is due. Posts without a time use 9:00 AM.</p>
    <button className="loam-primary-button" disabled={state==='busy'} onClick={toggle}>
      {state==='on'?'Turn off notifications on this device':state==='busy'?'Checking notifications…':'Enable notifications'}
    </button>
    {state==='error' && <p role="alert">Couldn’t confirm notifications. Check your connection and try again.</p>}
  </section>
}
