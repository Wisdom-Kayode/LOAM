import { useRef, type PointerEvent, type ReactNode } from 'react'
import { Modal } from './Modal'

export function NavigationDrawer({ open, preview, onClose, children }: {
  open: boolean
  preview?: boolean
  onClose: () => void
  children: ReactNode
}) {
  const gesture = useRef<{ id: number; x: number; y: number; tracking: boolean } | null>(null)
  const suppressClick = useRef(false)
  const reset = (panel: HTMLElement) => {
    const dialog = panel.closest('dialog')
    dialog?.removeAttribute('data-swipe-dragging')
    dialog?.style.removeProperty('--loam-drawer-drag')
    gesture.current = null
  }

  function follow(event: PointerEvent<HTMLElement>) {
    const start = gesture.current
    if (!start || event.pointerId !== start.id) return
    const dx = event.clientX - start.x
    const dy = event.clientY - start.y
    if (!start.tracking) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 10) return
      if (dx >= 0 || Math.abs(dy) > -dx * .7) {
        gesture.current = null
        return
      }
      start.tracking = true
      suppressClick.current = true
    }
    const dialog = event.currentTarget.closest('dialog')
    dialog?.setAttribute('data-swipe-dragging', '')
    dialog?.style.setProperty('--loam-drawer-drag', Math.min(0, dx) + 'px')
  }

  return <Modal open={open} preview={preview} label="Studio navigation" className="loam-menu-dialog" onClose={onClose}>
    <aside className="loam-side-menu"
      onPointerDown={(event) => {
        suppressClick.current = false
        if (!preview && event.pointerType === 'touch' && event.isPrimary) {
          gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY, tracking: false }
        }
      }}
      onPointerMove={follow}
      onPointerCancel={(event) => reset(event.currentTarget)}
      onPointerUp={(event) => {
        const start = gesture.current
        if (!start || event.pointerId !== start.id) return
        const close = start.tracking && start.x - event.clientX >= 64
        reset(event.currentTarget)
        if (close) onClose()
      }}
      onClickCapture={(event) => {
        if (!suppressClick.current || event.detail === 0) return
        suppressClick.current = false
        event.preventDefault()
        event.stopPropagation()
      }}>
      {children}
    </aside>
  </Modal>
}
