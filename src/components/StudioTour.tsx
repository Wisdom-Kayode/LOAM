import { useLayoutEffect, useRef, useState } from 'react'
import { AssistantAvatar } from './AssistantAvatar'
import { ProfileNameForm } from './ProfileNameForm'
import type { AssistantState } from '../lib/feedback'

const speech = 'SpeechRecognition' in window || 'webkitSpeechRecognition' in window
const record = !!navigator.mediaDevices?.getUserMedia && 'MediaRecorder' in window
const methods = record && speech ? "Not in the mood to type? Record your thoughts or turn your voice into text."
  : record ? "Type a few words or record your thoughts here."
  : speech ? "Type a few words or turn your voice into text here." : "Type a few words here. You can always come back and add more."
const steps: [string, string, string, AssistantState][] = [
  ['Welcome', '', "Hey! Welcome to LOAM. I'm Padi. A line for a story, a melody, or a project idea can all start here.", 'greeting'],
  ['Today', '.loam-today-feature', "This is your studio. Pick up where you left off, start something new or see how your week is going.", 'idle'],
  ['Capture an idea', '[data-tour="capture"]', "Got an idea? Capture it here before it disappears. Even a few words are enough to get started.", 'thinking'],
  ['Capture methods', '[data-tour="methods"]', methods, 'listening'],
  ['Idea Bank', '[data-tab="ideas"]', "Find your ideas here and keep building on them. Notes, recordings, and drafts stay with the idea.", 'success'],
  ['Calendar', '[data-tab="calendar"]', "Plan when to share an essay, a song, or any other work.", 'thinking'],
  ['Publishing Rhythm', '[data-tour="rhythm"]', "Set a publishing goal that works for you. I'll help you keep track of your progress, without the pressure.", 'success'],
  ['AI assistant', '.loam-ai-float', "And that's me! Whenever you're stuck, need a fresh perspective or want help developing an idea, just tap here.", 'greeting'],
  ['Settings', '[aria-label="Open Settings"]', "You can make LOAM feel more like you in Settings. That's it. Let's create something!", 'success'],
]

export function StudioTour({ step, move, exit, onSaveName, nameDraftKey }: {
  step: number
  move: (step: number) => void
  exit: (finished: boolean) => void
  onSaveName?: (name: string) => Promise<void>
  nameDraftKey: string
}) {
  const [title, selector, text, expression] = steps[step]
  const dialog = useRef<HTMLDialogElement>(null)
  const card = useRef<HTMLDivElement>(null)
  const ring = useRef<HTMLDivElement>(null)
  const [waiting, setWaiting] = useState(Boolean(selector))
  const [missing, setMissing] = useState(false)
  useLayoutEffect(() => {
    const host = dialog.current!
    const bubble = card.current!
    const spot = ring.current!
    host.showModal()
    bubble.focus({ preventScroll: true })
    let frame = 0
    let previous = ''
    let scrolled = false
    let ready = false
    const timeout = setTimeout(() => setMissing(true), 6000)
    function place() {
      if (!selector) return
      frame = requestAnimationFrame(place)
      let target = document.querySelector<HTMLElement>(selector)
      if (target && target.offsetHeight > host.clientHeight - 180) {
        const focus = step === 1 ? '.loam-focus-label' : step === 6 ? 'h2' : ''
        if (focus) target = target.querySelector<HTMLElement>(focus) ?? target
      }
      if (!target || !target.getClientRects().length || getComputedStyle(target).visibility !== 'visible' ||
        Number(getComputedStyle(target).opacity) === 0) {
        if (ready) {
          ready = false
          setWaiting(true)
          setMissing(true)
        }
        spot.hidden = true
        previous = ''
        return
      }
      if (!scrolled && ![4,5,7].includes(step)) {
        target.scrollIntoView({ block: step === 2 ? 'nearest' : 'start', behavior: 'instant' })
        scrolled = true
      }
      const r = target.getBoundingClientRect()
      const w = host.clientWidth, h = host.clientHeight
      if (!r.width || !r.height || r.top < -1 || r.left < -1 || r.bottom > h + 1 || r.right > w + 1) {
        if (ready) {
          ready = false
          setWaiting(true)
          setMissing(true)
        }
        spot.hidden = true
        previous = ''
        scrolled = false
        return
      }
      const above = r.top > h - r.bottom
      const room = (above ? r.top : h - r.bottom) - 28
      const signature = [r.left,r.top,r.width,r.height,w,h].join()
      if (signature === previous) return
      previous = signature
      spot.hidden = false
      Object.assign(spot.style, { top: r.top - 3 + 'px', left: r.left - 3 + 'px', width: r.width + 6 + 'px', height: r.height + 6 + 'px' })
      const compact = room < 145 && w > 580
      Object.assign(bubble.style, {
        top: above ? 'auto' : r.bottom + 14 + 'px',
        bottom: above ? h - r.top + 14 + 'px' : 'auto',
        maxHeight: Math.max(85,room) + 'px',
        width: compact ? 'min(540px, 95%)' : '',
      })
      clearTimeout(timeout)
      ready = true
      setWaiting(false)
    }
    place()
    return () => { clearTimeout(timeout); cancelAnimationFrame(frame); host.close() }
  }, [selector, step])
  return <dialog className="studio-tour" ref={dialog} aria-label="Studio tour" onCancel={e => { e.preventDefault(); exit(false) }}>
    <div ref={ring} className="tour-ring" hidden />
    <div className="tour-bubble" ref={card} tabIndex={-1}>
      <header><AssistantAvatar state={expression} /><div><small>{step + 1} of {steps.length}</small><h2>{title}</h2></div>
        <button type="button" onClick={() => exit(false)}>Skip</button>
      </header>
      <p aria-live="polite">{waiting ? missing ? 'This area is unavailable. You can continue or replay the tour in Settings.' : 'Opening this part of your studio…' : text}</p>
      {step === 0 && onSaveName && <ProfileNameForm name="" draftKey={nameDraftKey} onSave={onSaveName} />}
      <footer>
        {step > 0 && <button type="button" onClick={() => move(step - 1)}>Back</button>}
        <button type="button" className="loam-primary-button" disabled={waiting && !missing}
          onClick={() => step === steps.length - 1 ? exit(true) : move(step + 1)}>{step === steps.length - 1 ? 'Finish' : 'Next'}</button>
      </footer>
    </div>
  </dialog>
}
