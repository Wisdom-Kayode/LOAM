import { useEffect, useState } from 'react'

export function Skeleton({ kind = 'text', className = '' }: { kind?: 'text' | 'icon' | 'button' | 'card' | 'avatar' | 'chart'; className?: string }) {
  return <span aria-hidden="true" className={`loam-skeleton loam-skeleton-${kind} ${className}`} />
}

export function ScreenSkeleton({ label = 'Loading your studio', variant = 'list' }: { label?: string; variant?: 'list' | 'editor' | 'calendar' | 'chart' }) {
  const [slow, setSlow] = useState(false)
  useEffect(() => { const timer = setTimeout(() => setSlow(true), 8000); return () => clearTimeout(timer) }, [])
  return <section className="loam-loading-screen" role="status" aria-label={label} aria-busy="true">
    <Skeleton className="loam-skeleton-heading" />
    {variant === 'calendar' || variant === 'chart' ? <Skeleton kind="chart" /> : <>
      <div className="loam-skeleton-row"><Skeleton kind="avatar" /><Skeleton kind="text" /></div>
      <Skeleton kind="card" /><Skeleton kind={variant === 'editor' ? 'card' : 'text'} /><Skeleton kind="button" />
    </>}
    <span className="loam-sr-only">{label}</span>
    {slow && <div><p>This screen is taking longer than usual. Check your connection, or try reloading the app.</p><button type="button" className="loam-inverse-button" onClick={() => window.location.reload()}>Reload app</button></div>}
  </section>
}
