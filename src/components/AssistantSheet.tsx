import { Maximize2, Minimize2, X } from 'lucide-react'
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
    else { element.close(); setExpanded(false) }
    return () => {
      element.close()
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true })
    }
  }, [open])
  return <dialog ref={dialog} className={`loam-assistant-sheet ${expanded ? 'is-expanded' : ''}`} aria-label={name}
    onCancel={(event) => { event.preventDefault(); onClose() }}>
    <div className="loam-sheet-controls">
      <button type="button" className="loam-icon-button" aria-label="Minimize" title="Minimize" onClick={onClose}><X size={21} /></button>
      <button type="button" className="loam-icon-button" aria-label={expanded ? 'Smaller view' : 'Full screen'}
        title={expanded ? 'Smaller view' : 'Full screen'} aria-pressed={expanded} onClick={() => setExpanded(!expanded)}>
        {expanded ? <Minimize2 size={20} /> : <Maximize2 size={20} />}
      </button>
    </div>
    <div className="loam-sheet-avatar" data-state={state} data-animate={animate}><AssistantAvatar state={state} /><span role="status">{state === 'thinking' ? 'Thinking...' : state === 'offline' ? 'Offline' : state === 'responding' ? 'Response ready' : state === 'error' ? 'Please try again' : state === 'listening' ? 'Listening' : state === 'success' ? 'Done' : name}</span></div>
    {children}
  </dialog>
}
