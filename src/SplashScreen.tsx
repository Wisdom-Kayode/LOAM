// Keep the static logo mounted across the transition from HTML to React.
// Never delay the first usable render or remount the splash on navigation.
export function finishLaunch() {
  const splash = document.getElementById('boot-splash')
  if (!splash || splash.hasAttribute('data-ready')) return
  splash.dataset.ready = 'true'
  splash.setAttribute('aria-hidden', 'true')
  splash.inert = true
  window.dispatchEvent(new Event('loam-ready'))
  const remove = () => splash.remove()
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) remove()
  else {
    splash.addEventListener('transitionend', remove, { once: true })
    setTimeout(remove, 250)
  }
}
