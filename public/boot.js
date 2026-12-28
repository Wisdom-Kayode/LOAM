// This watchdog also runs when the React bundle cannot be downloaded.
;(() => {
  const splash = document.getElementById('boot-splash')
  const visibility = () => { document.documentElement.dataset.pageHidden = String(document.hidden) }
  visibility()
  document.addEventListener('visibilitychange', visibility)
  if (!splash || splash.hasAttribute('data-app-ready')) return
  splash.dataset.watchdog = 'true'
  const recovery = document.getElementById('boot-recovery')
  recovery.querySelector('a').addEventListener('click', event => {
    event.preventDefault()
    location.reload()
  })
  function fail(event) {
    if (splash.hasAttribute('data-app-ready')) return
    splash.querySelector('.padi-loading').hidden = true
    if (!navigator.onLine || event?.type === 'error') {
      recovery.querySelector('h1').textContent = navigator.onLine ? 'LOAM couldn’t finish loading' : 'You’re offline'
      recovery.querySelector('p').textContent = 'Check your Wi-Fi or mobile data, then reload LOAM to finish opening it.'
    }
    recovery.hidden = false
  }
  const timer = setTimeout(fail, 7000)
  const moduleError = event => {
    if (event.target instanceof HTMLScriptElement && event.target.type === 'module') fail(event)
    if (event.target instanceof HTMLLinkElement && event.target.hasAttribute('data-app-css')) fail(event)
  }
  if (document.querySelector('link[data-app-css][data-failed]')) fail({type:'error'})
  window.addEventListener('error', moduleError, true)
  window.addEventListener('loam-ready', () => {
    clearTimeout(timer)
    window.removeEventListener('error', moduleError, true)
  }, { once: true })
})()
