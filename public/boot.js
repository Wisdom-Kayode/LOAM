// This watchdog also runs when the React bundle cannot be downloaded.
;(() => {
  const splash = document.getElementById('boot-splash')
  const visibility = () => { document.documentElement.dataset.pageHidden = String(document.hidden) }
  visibility()
  document.addEventListener('visibilitychange', visibility)
  if (!splash || splash.hasAttribute('data-ready')) return
  splash.dataset.watchdog = 'true'
  const recovery = document.getElementById('boot-recovery')
  recovery.querySelector('a').addEventListener('click', event => {
    event.preventDefault()
    location.reload()
  })
  function fail() {
    if (splash.hasAttribute('data-ready')) return
    splash.querySelector('.boot-logo').hidden = true
    recovery.hidden = false
  }
  const timer = setTimeout(fail, 15000)
  const moduleError = event => {
    if (event.target instanceof HTMLScriptElement && event.target.type === 'module') fail()
  }
  window.addEventListener('error', moduleError, true)
  window.addEventListener('loam-ready', () => {
    clearTimeout(timer)
    window.removeEventListener('error', moduleError, true)
  }, { once: true })
})()
