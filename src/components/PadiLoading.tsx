import { useEffect, useState } from 'react'
import avatar from '../assistant.webp'

export function PadiLoading({ label, size = 'compact', row = false, animate = true }: {
  label?: string
  size?: 'page' | 'section' | 'compact' | 'inline'
  row?: boolean
  animate?: boolean
}) {
  return <span className="padi-loading" data-size={size} data-layout={row ? 'row' : undefined}
    data-motion={animate ? undefined : 'off'} aria-hidden={label ? undefined : true}>
    <span className="padi-loading-art" aria-hidden="true">
      <img src={avatar} alt="" draggable={false} />
      <span className="padi-loading-balls"><span /><span /><span /></span>
    </span>
    {label && <span className="padi-loading-status" role="status">{label}</span>}
  </span>
}

const screenLabels = {
  settings: 'Opening Settings…',
  calendar: 'Opening your calendar…',
  rhythm: 'Opening your rhythm…',
  trash: 'Opening Trash…',
  assistant: 'Opening your conversations…',
}

export function ScreenLoading({ screen, animate }: { screen: keyof typeof screenLabels; animate: boolean }) {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), 8000)
    return () => window.clearTimeout(timer)
  }, [screen])

  return <section className="loam-loading-screen" data-loading={screen}>
    <PadiLoading label={screenLabels[screen]} size="section" animate={animate} />
    {slow && <p className="loam-muted" role="status">Still opening. Check your connection. If this takes too long, you’ll be able to retry.</p>}
  </section>
}
