import { useEffect, useRef, type ReactNode } from 'react'

export function Modal({ open = true, preview, label, className, onClose, children }: {
  open?: boolean
  preview?: boolean
  label: string
  className: string
  onClose: () => void
  children: ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const element = dialog.current
    if (!element || preview || !open) return
    const trigger = document.activeElement
    element.showModal()
    return () => {
      element.close()
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true })
    }
  }, [open, preview])

  return (
    <dialog open={preview || undefined} data-preview={preview || undefined} ref={dialog} aria-label={label} className={className}
      onCancel={(event) => { event.preventDefault(); onClose() }}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return
        const panel = event.currentTarget.getBoundingClientRect()
        if (event.clientX < panel.left || event.clientX > panel.right ||
          event.clientY < panel.top || event.clientY > panel.bottom) onClose()
      }}>
      {children}
    </dialog>
  )
}
