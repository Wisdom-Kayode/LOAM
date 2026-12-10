import { AssistantAvatar } from './AssistantAvatar'
import type { AssistantState } from '../lib/feedback'
import { useEffect, useRef, useState, type ReactNode } from 'react'

export function AssistantSheet({ open, onClose, name, children, state, animate }: { open: boolean; onClose: () => void; name: string; state: AssistantState; animate: boolean; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [expanded, setExpanded] = useState(false)
  useEffect(() => {
    const element = dialog.current
    if (!element) return
    const trigger = document.activeElement
    if (open) element.showModal()
    else element.close()
    return () => {
      element.close()
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus()
    }
  }, [open])
  return <dialog ref={dialog} className={`loam-assistant-sheet ${expanded ? 'is-expanded' : ''}`} aria-label={name}
    onCancel={(event) => { event.preventDefault(); onClose() }}>
    <div className="loam-sheet-controls"><button type="button" className="loam-inverse-button" onClick={onClose}>Minimize</button>
      <button type="button" className="loam-inverse-button" aria-pressed={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? 'Smaller view' : 'Full screen'}</button></div>
    <div className="loam-sheet-avatar" data-state={state} data-animate={animate}><AssistantAvatar state={state} /><span role="status">{state === 'thinking' ? 'Thinking...' : state === 'offline' ? 'Offline' : state === 'responding' ? 'Response ready' : state === 'error' ? 'Please try again' : name}</span></div>
    {children}
  </dialog>
}
