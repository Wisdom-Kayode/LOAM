import type { AssistantState } from '../lib/feedback'
import robot from '../assistant.webp'
import { useEffect, useState } from 'react'

export function AssistantAvatar({ state }: { state: AssistantState }) {
  const [loaded, setLoaded] = useState(false)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!failed) return
    const retry = () => {
      if (!navigator.onLine || document.hidden) return
      setFailed(false)
      setAttempt(previous => previous + 1)
    }
    const timer = window.setTimeout(retry, Math.min(30000, 1500 * 2 ** attempt))
    window.addEventListener('online', retry)
    document.addEventListener('visibilitychange', retry)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('online', retry)
      document.removeEventListener('visibilitychange', retry)
    }
  }, [failed, attempt])
  return <span data-expression={state} className="loam-avatar-svg" data-loading-avatar={!loaded} aria-hidden="true">
    <img key={attempt} src={robot} alt="" draggable={false}
      onLoad={() => setLoaded(true)} onError={() => { setLoaded(false); setFailed(true) }} />
  </span>
}
