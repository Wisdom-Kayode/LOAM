import { useEffect, useRef, type ReactNode } from 'react'

type Plot = { current: number[]; previous: number[]; days: number; compact: boolean }
type Engine = {
  addView(options: { hostElement: HTMLDivElement; initialData: string }): number
  removeView(id: number): void
}

declare global {
  interface Window {
    loamFlutterChartPainted?: (id: number) => void
    loamFlutterChartUpdate?: (id: number, plot: string) => void
  }
}

const hosts = new Map<number, HTMLDivElement>()
let engine: Promise<Engine> | undefined

function startEngine() {
  if (engine) return engine
  engine = new Promise<Engine>((resolve, reject) => {
    const script = document.createElement('script')
    const timer = window.setTimeout(() => finish(), 15000)
    function ready(event: Event) { finish((event as CustomEvent<Engine>).detail) }
    function failed() { finish() }
    function finish(app?: Engine) {
      clearTimeout(timer)
      window.removeEventListener('loam-flutter-ready', ready)
      window.removeEventListener('loam-flutter-failed', failed)
      script.removeEventListener('error', failed)
      if (app) resolve(app)
      else reject(new Error('Flutter charts unavailable'))
    }
    window.loamFlutterChartPainted = (id) => {
      const host = hosts.get(id)
      if (host) host.dataset.rendered = 'true'
    }
    window.addEventListener('loam-flutter-ready', ready)
    window.addEventListener('loam-flutter-failed', failed)
    script.addEventListener('error', failed)
    script.src = import.meta.env.BASE_URL + 'flutter-ui/flutter_bootstrap.js'
    script.async = true
    document.head.append(script)
  })
  return engine
}

function color(styles: CSSStyleDeclaration, variable: string, fallback: number) {
  const raw = styles.getPropertyValue(variable).trim()
  const match = /^#([0-9a-f]{3}|[0-9a-f]{6})(?:[0-9a-f]{2})?$/i.exec(raw)
  if (!match) return fallback
  const hex = match[1].length === 3 ? Array.from(match[1], x => x + x).join('') : match[1]
  return 0xff000000 + Number.parseInt(hex, 16)
}

export function FlutterChart({ plot, children }: { plot: Plot; children: ReactNode }) {
  const surface = useRef<HTMLDivElement>(null)
  const current = useRef(plot)
  const redraw = useRef<() => void>(() => {})
  current.current = plot

  useEffect(() => {
    const host = surface.current
    if (!host) return
    let stopped = false
    let id: number | undefined
    let app: Engine | undefined
    const serialize = () => {
      const styles = getComputedStyle(host)
      return JSON.stringify({
        ...current.current,
        accent: color(styles, '--loam-feature', 0xff205841),
        muted: color(styles, '--on-surface-variant', 0xff495c70),
        grid: color(styles, '--loam-line', 0xffd4dfea),
      })
    }
    redraw.current = () => {
      if (id !== undefined) window.loamFlutterChartUpdate?.(id, serialize())
    }
    const theme = new MutationObserver(() => redraw.current())
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-accent'] })
    let requested = false
    const upgrade = () => {
      if (requested) return
      if (!navigator.onLine) {
        window.addEventListener('online', upgrade, { once: true })
        return
      }
      requested = true
      void startEngine().then((loaded) => {
        if (stopped) return
        app = loaded
        id = app.addView({ hostElement: host, initialData: serialize() })
        hosts.set(id, host)
      }).catch(() => { host.dataset.rendered = 'false' })
    }
    const lost = () => { host.dataset.rendered = 'false' }
    host.addEventListener('webglcontextlost', lost, true)
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some(entry => entry.isIntersecting)) return
      observer.disconnect()
      upgrade()
    })
    observer.observe(host.parentElement!)
    return () => {
      stopped = true
      observer.disconnect()
      window.removeEventListener('online', upgrade)
      theme.disconnect()
      host.removeEventListener('webglcontextlost', lost, true)
      redraw.current = () => {}
      if (id !== undefined) {
        hosts.delete(id)
        app?.removeView(id)
      }
    }
  }, [])

  useEffect(() => redraw.current(), [plot])

  return <div className="loam-flutter-chart" aria-hidden="true">
    <div ref={surface} className="loam-flutter-chart-surface" />
    {children}
  </div>
}
