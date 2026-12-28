import { useState, useSyncExternalStore } from 'react'
import { isAppleMobile, isInstalledApp } from '../lib/displayMode'
import { pendingHomeScreenSession } from '../lib/homeScreenSession'
import { PadiLoading } from './PadiLoading'
import './InstallLoam.css'

type InstallEvent = Event & {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}
const mode = matchMedia('(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui), (display-mode: window-controls-overlay)')
const key = 'loam-install-after'
const listeners = new Set<() => void>()
let deferred: InstallEvent | undefined
let installed = false
let after = 0
try { after = Number(localStorage.getItem(key)) || 0 } catch { /* session only */ }
function update() { listeners.forEach(listener => listener()) }
function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
function dismiss() {
  after = Date.now() + 14 * 86400000
  try { localStorage.setItem(key, String(after)) } catch { /* session only */ }
  update()
}
// Capture the one-shot event even if authentication is still restoring.
window.addEventListener('beforeinstallprompt', event => {
  if (!('prompt' in event)) return
  event.preventDefault()
  deferred = event as InstallEvent
  update()
})
window.addEventListener('appinstalled', () => {
  installed = true
  deferred = undefined
  dismiss()
})
mode.addEventListener('change', update)
window.addEventListener('pageshow', update)
window.addEventListener('storage', event => {
  if (event.key !== key) return
  after = Number(event.newValue) || 0
  update()
})
function available() {
  if (!window.isSecureContext || window.top !== window || installed || isInstalledApp()) return ''
  if (deferred) return 'native'
  const ua = navigator.userAgent
  if (isAppleMobile() && /Version\/.+Safari\//.test(ua)) return 'ios'
  if (/Macintosh/.test(ua) && /Version\/(1[7-9]|[2-9]\d).*Safari\//.test(ua)) return 'mac'
  if (/Android/.test(ua) && !/; wv\)/.test(ua)) return 'android'
  return ''
}

export function InstallLoam({ settings = false }: { settings?: boolean }) {
  const kind = useSyncExternalStore(subscribe, () => settings || Date.now() >= after ? available() : '')
  const [open, setOpen] = useState(!settings)
  const [status, setStatus] = useState<'idle'|'waiting'|'accepted'|'error'|'guide'|'preparing'>('idle')
  const android = /Android/.test(navigator.userAgent)
  if (isInstalledApp() || installed || (!kind && status === 'idle')) return null
  function close() {
    setOpen(false)
    setStatus('idle')
    if (!settings) dismiss()
  }
  async function install() {
    setOpen(true)
    const pending = kind === 'ios' && pendingHomeScreenSession()
    if (pending) {
      setStatus('preparing')
      await pending
    }
    const event = deferred
    if (!event) { setStatus('guide'); return }
    deferred = undefined
    setStatus('waiting')
    try {
      await event.prompt()
      const choice = await event.userChoice
      if (choice.outcome === 'dismissed') close()
      else setStatus('accepted')
    } catch { setStatus('error') }
    update()
  }
  const label = kind === 'native' ? 'Install LOAM' : 'How to install LOAM'
  if (!open) return settings && kind ? <button type="button" className="loam-text-button" onClick={install}>{label}</button> : null
  return <aside className="loam-tile loam-install-card" aria-label="Install LOAM">
    <button className="install-close" type="button" aria-label="Dismiss installation" onClick={close}>×</button>
    <div className="flex items-center gap-3">
      <img width="36" height="36" className="rounded-xl" src={import.meta.env.BASE_URL + 'logos/loam-192.png'} alt="" />
      <h2>LOAM on your device</h2>
    </div>
    {status === 'idle' ? <button className="loam-primary-button" type="button" onClick={install}>{label}</button>
      : status === 'preparing' ? <PadiLoading row label="Preparing Home Screen sign-in…" />
      : status === 'waiting' ? <p role="status">Confirm in your browser.</p>
      : status === 'accepted' ? <p role="status">Installation requested. {android ? 'Check your apps for LOAM. If it’s missing from Home, press and hold its icon in Apps and drag it to Home.' : 'Check your device’s apps for LOAM.'}</p>
      : kind === 'ios' ? <ol>
        <li>In Safari, tap Share.</li>
        <li>Choose <strong>Add to Home Screen</strong>.</li>
        <li>Turn on <strong>Open as Web App</strong> if shown, then tap <strong>Add</strong>.</li>
      </ol> : <p role="status">
        {status === 'error' && 'The install prompt couldn’t open. '}
        {kind === 'mac' ? 'In Safari, choose File → Add to Dock, then Add.'
          : /SamsungBrowser/.test(navigator.userAgent) ? 'Open the browser menu and choose Add page to → Home screen. Confirm when prompted.'
          : 'Open the browser menu and choose Install app or Add to Home screen. Confirm when prompted.'}
      </p>}
  </aside>
}
