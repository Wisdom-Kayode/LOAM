/// <reference types="vite/client" />
import { reportFailure } from './lib/recovery'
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

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch((error) => {
    reportFailure('offline-cache', error)
  })
}

// Programmatic focus in dialogs should follow the last way the user interacted.
window.addEventListener('pointerdown', () => {
  document.documentElement.dataset.loamInput = 'pointer'
}, { capture: true, passive: true })
window.addEventListener('keydown', (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey) return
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
