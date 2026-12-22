import { useEffect, useMemo, useState } from 'react'
import { recentFirst } from './ideaOrder'
import type { Idea } from '../types'

const interval = 60_000

// Owned by the workspace so switching screens never restarts the minute.
export function useTodayRotation(ideas: Idea[], enabled: boolean) {
  const slides = useMemo(() => {
    const available = ideas.filter(idea => idea.status !== 'posted').sort(recentFirst)
    return enabled ? available : available.slice(0, 1)
  }, [ideas, enabled])
  const [paused, setPaused] = useState(false)
  const [position, setPosition] = useState(() => ({ id: '', since: Date.now() }))
  const index = Math.max(0, slides.findIndex(item => item.id === position.id))
  const count = slides.length

  function setSlide(i: number) {
    setPosition({ id: slides[i].id, since: Date.now() })
  }

  useEffect(() => {
    if (paused || count < 2) return
    let timer: number
    function tick() {
      window.clearTimeout(timer)
      if (document.hidden) return
      const elapsed = Date.now() - position.since
      const steps = Math.floor(elapsed / interval)
      if (steps < 1) {
        timer = window.setTimeout(tick, interval - elapsed)
      } else if (document.querySelector('.loam-today-feature :active, .loam-today-feature :focus-visible')) {
        timer = window.setTimeout(tick, 500)
      } else {
        setPosition({ id: slides[(index + steps) % count].id, since: position.since + steps * interval })
      }
    }
    tick()
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [slides, count, index, paused, position])

  function togglePause() {
    setSlide(index)
    setPaused(!paused)
  }
  return { slides, index, setSlide, paused, togglePause }
}
