import { useState, useSyncExternalStore } from 'react'
import { isAppleMobile, isInstalledApp } from '../lib/displayMode'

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
  update()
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
  if (/Android.*Firefox\//.test(ua)) return 'firefox'
  return ''
}

export function InstallLoam({ settings = false }: { settings?: boolean }) {
  const kind = useSyncExternalStore(subscribe, () => settings || Date.now() >= after ? available() : '')
  const [instructions, setInstructions] = useState(false)
  const [error, setError] = useState(false)
  if (!kind) return error && settings ? <p role="status">Installation could not open. Check your browser menu.</p> : null
  async function install() {
    if (kind !== 'native') { setInstructions(true); return }
    const event = deferred
    if (!event) return
    deferred = undefined
    try {
      await event.prompt()
      await event.userChoice
      dismiss()
    } catch { setError(true); update() }
  }
  return <section className="loam-tile rhythm-card" aria-label="Install LOAM">
    <div className="flex items-center gap-3">
      <img width="48" height="48" className="rounded-xl" src={import.meta.env.BASE_URL + 'logos/loam-192.png'} alt="" />
      <h2>Take LOAM with you</h2>
    </div>
    <p>Add LOAM to your home screen for quicker access whenever inspiration strikes.</p>
    {kind === 'ios' ? <>
      <ol className="list-decimal pl-5">
        <li>Tap <strong>Share</strong> in Safari.</li>
        <li>Choose <strong>Add to Home Screen</strong>.</li>
        <li>Turn on <strong>Open as Web App</strong> if shown, then tap <strong>Add</strong>.</li>
      </ol>
      <p>Add LOAM while signed in to carry your account into the new Home Screen app. If it asks you to sign in, use the same account to load your synced work.</p>
    </> : instructions && kind !== 'native' ? <p role="status">{kind === 'mac' ? 'In Safari on macOS Sonoma or later, choose File → Add to Dock, then Add.'
      : 'In Firefox, open the browser menu and choose Install or Add to Home screen. Confirm in the browser.'}</p>
      : <button className="loam-primary-button" type="button" onClick={install}>{kind === 'native' ? 'Install LOAM' : 'How to install LOAM'}</button>}
    {!settings && <button className="loam-text-button" type="button" onClick={dismiss}>Not now</button>}
  </section>
}
