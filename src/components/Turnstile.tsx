import { useEffect, useRef } from 'react'

type TurnstileApi = {
  render: (container: HTMLElement, options: {
    sitekey: string
    callback: (token: string) => void
    'expired-callback': () => void
    'error-callback': () => void
  }) => string
  remove: (id: string) => void
}

let loader: Promise<TurnstileApi> | undefined

function loadTurnstile() {
  if (loader) return loader
  loader = new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    script.async = true
    script.onload = () => {
      const api = (window as Window & { turnstile?: TurnstileApi }).turnstile
      if (api) resolve(api)
      else reject(new Error('Verification unavailable'))
    }
    script.onerror = () => reject(new Error('Verification unavailable'))
    document.head.append(script)
  })
  return loader
}

export function Turnstile({ siteKey, onToken, onUnavailable }: {
  siteKey: string
  onToken: (value: string) => void
  onUnavailable: () => void
}) {
  const container = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let active = true
    let remove: (() => void) | undefined

    void loadTurnstile().then((api) => {
      if (!active || !container.current) return
      const id = api.render(container.current, {
        sitekey: siteKey,
        callback: onToken,
        'expired-callback': () => onToken(''),
        'error-callback': onUnavailable,
      })
      remove = () => api.remove(id)
    }).catch(() => { if (active) onUnavailable() })

    return () => {
      active = false
      remove?.()
    }
  }, [siteKey, onToken, onUnavailable])

  return <div ref={container} className="loam-captcha" />
}
