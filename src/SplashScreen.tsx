// Keep the same indicator onscreen while React restores the initial session.
export function updateLaunch(waitingForSession: boolean) {
  const splash = document.getElementById('boot-splash')
  if (!splash) return
  const pending = document.querySelector<HTMLLinkElement>('link[data-app-css][media="print"]')
  if (pending) {
    const loaded = () => updateLaunch(waitingForSession)
    pending.addEventListener('load', loaded, { once: true })
    return () => pending.removeEventListener('load', loaded)
  }
  if (!splash.hasAttribute('data-app-ready')) {
    splash.dataset.appReady = 'true'
    splash.dataset.watchdog = 'true'
    window.dispatchEvent(new Event('loam-ready'))
  }
  if (waitingForSession) {
    splash.querySelector<HTMLElement>('.padi-loading')!.hidden = false
    splash.querySelector<HTMLElement>('#boot-recovery')!.hidden = true
  } else {
    splash.remove()
  }
}
