/// <reference types="vite/client" />
import { ErrorBoundary } from './components/ErrorBoundary'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles.css'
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
    console.warn('LOAM offline cache could not be installed', error)
  })
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary><App /></ErrorBoundary>
    {import.meta.env.PROD && <Analytics beforeSend={(event) => ({ ...event, url: analyticsUrl(event.url) })} />}
    {import.meta.env.PROD && <SpeedInsights beforeSend={(event) => ({ ...event, url: analyticsUrl(event.url) })} />}
  </StrictMode>
)
