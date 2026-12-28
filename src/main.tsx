/// <reference types="vite/client" />
import { prepareSpeechAfterInteraction } from './lib/speechModel'
import { reportFailure } from './lib/recovery'
import { keepFocusedFieldVisible } from './lib/keyboardViewport'
import { ErrorBoundary } from './components/ErrorBoundary'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles.css'
import './theme.css'
import App from './App'
import { Analytics } from '@vercel/analytics/react'
import { SpeedInsights } from '@vercel/speed-insights/react'

// Auth callback URLs can contain sensitive query parameters or fragments.
function analyticsUrl(url: string) {
  const clean = new URL(url, window.location.origin)
  clean.search = ''
  clean.hash = ''
  return clean.href
}

if (import.meta.env.PROD) prepareSpeechAfterInteraction()
keepFocusedFieldVisible()

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  let registering = false
  let registration: ServiceWorkerRegistration | undefined
  let controller = navigator.serviceWorker.controller
  let pending = false
  let lastActivity = Date.now()
  const activity = () => { lastActivity = Date.now() }
  for (const event of ['pointerdown','input','keydown']) window.addEventListener(event, activity, true)

  function applyUpdate() {
    if (!pending || document.hidden || Date.now() - lastActivity < 3000) return
    if (!document.querySelector('.loam-studio[data-update-safe="true"]') ||
        document.querySelector('[role="dialog"],dialog[open],.loam-toast,input:focus,textarea:focus,[contenteditable]:focus') ||
        Array.from(document.querySelectorAll('audio')).some(audio => !audio.paused) ||
        location.search || location.hash.includes('=')) return
    pending = false
    location.reload()
  }
  function checkUpdate() {
    if (document.hidden || !navigator.onLine) return
    if (!registration) void prepareOffline()
    else void registration.update().catch(() => { /* Retry on next foreground check. */ })
  }
  window.setInterval(applyUpdate, 2000)
  window.setInterval(checkUpdate, 60000)
  document.addEventListener('visibilitychange', checkUpdate)
  window.addEventListener('pageshow', checkUpdate)
  window.addEventListener('focus', checkUpdate)
  async function prepareOffline() {
    if (registering || !navigator.onLine) return
    registering = true
    try {
      registration = await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, {updateViaCache: 'none'})
      void registration.update().catch(() => {})
      const warm = () => registration?.active?.postMessage('loam-warm')
      if (registration.active) warm()
      else void navigator.serviceWorker.ready.then(warm)
    } catch (error) {
      reportFailure('offline-cache', error)
    } finally { registering = false }
  }
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    const next = navigator.serviceWorker.controller
    if (controller && next && controller !== next) pending = true
    controller = next
    next?.postMessage('loam-warm')
  })
  window.addEventListener('online', prepareOffline)
  void prepareOffline()
  window.setTimeout(() => { if (!navigator.serviceWorker.controller) void prepareOffline() }, 45000)
}

// Programmatic focus in dialogs should follow the last way the user interacted.
window.addEventListener('pointerdown', () => {
  document.documentElement.dataset.loamInput = 'pointer'
}, { capture: true, passive: true })
window.addEventListener('keydown', (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey || event.isComposing) return
  const target = event.target
  // Typing after a tap should keep pointer focus styling. Tab enables keyboard navigation.
  if (event.key !== 'Tab' && target instanceof HTMLElement &&
      (target.matches('input, textarea, select') || target.isContentEditable)) return
  document.documentElement.dataset.loamInput = 'keyboard'
}, { capture: true })

const fonts = document.querySelector<HTMLLinkElement>('#loam-fonts')
if (fonts) fonts.media = 'all'
createRoot(document.getElementById('root')!, {
  // The nearest boundary reports a sanitized failure category.
  onCaughtError: () => {},
  onRecoverableError: error => reportFailure('render-recovery', error),
}).render(
  <StrictMode>
    <ErrorBoundary><App /></ErrorBoundary>
    {import.meta.env.PROD && <Analytics beforeSend={(event) => ({ ...event, url: analyticsUrl(event.url) })} />}
    {import.meta.env.PROD && <SpeedInsights beforeSend={(event) => ({ ...event, url: analyticsUrl(event.url) })} />}
  </StrictMode>
)
