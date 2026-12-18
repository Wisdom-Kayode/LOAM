import { useEffect, useState } from 'react'

export function Skeleton({ kind = 'text', className = '' }: { kind?: 'text' | 'icon' | 'button' | 'card' | 'avatar' | 'chart'; className?: string }) {
  return <span aria-hidden="true" className={['loam-skeleton', 'loam-skeleton-' + kind, className].join(' ')} />
}

type Variant = 'settings' | 'calendar' | 'rhythm' | 'trash' | 'editor' | 'assistant'
function Rows({ count }: { count: number }) {
  return Array.from({ length: count }, (_, i) => <div key={i} className="loam-skeleton-row">
    <Skeleton /><Skeleton kind="button" />
  </div>)
}
export function ScreenSkeleton({ label = 'Loading your studio', variant }: { label?: string; variant: Variant }) {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 8000)
    return () => clearTimeout(timer)
  }, [])
  return <section className="loam-loading-screen" data-loading={variant} role="status" aria-label={label} aria-busy="true">
    <span className={variant === 'editor' ? 'loam-editor-loading-label' : 'loam-sr-only'}>{label}</span>
    <Skeleton className="loam-skeleton-heading" />
    {slow && <p>Still loading. Check your connection. If this takes too long, you’ll be able to retry.</p>}
    {variant === 'calendar' && <>
      <div className="loam-tile skeleton-calendar">
        <div className="loam-skeleton-row"><Skeleton /><Skeleton kind="icon" /><Skeleton kind="icon" /></div>
        <div className="skeleton-week">{Array.from({length: 42}, (_, i) => <Skeleton kind="icon" key={i} />)}</div>
      </div>
      <Skeleton /><Skeleton kind="card" />
    </>}
    {variant === 'rhythm' && <>
      <div className="loam-tile rhythm-card"><Rows count={1} /><Skeleton className="loam-skeleton-heading" /><Skeleton /><Skeleton /></div>
      <div className="loam-tile rhythm-card"><Skeleton /><div className="skeleton-week">{Array.from({length: 7}, (_, i) => <Skeleton key={i} kind="icon" />)}</div></div>
      <Skeleton kind="card" />
    </>}
    {variant === 'settings' && [2,3,4].map(count => <div key={count} className="loam-tile rhythm-card"><Skeleton /><Rows count={count} /></div>)}
    {variant === 'trash' && <><Skeleton /><Rows count={3} /></>}
    {variant === 'assistant' && <><div className="loam-skeleton-row"><Skeleton kind="avatar" /><Skeleton /></div><Skeleton kind="card" /><Rows count={1} /></>}
    {variant === 'editor' && <><div className="loam-skeleton-row"><Skeleton kind="button" /><Skeleton kind="button" /></div><Skeleton /><Skeleton kind="card" /><Rows count={2} /></>}
  </section>
}
