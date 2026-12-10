import { useEffect, useRef, type ReactNode } from 'react'

export function Modal({ label, className, onClose, children }: {
  label: string
  className: string
  onClose: () => void
  children: ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const element = dialog.current
    if (!element) return
    const trigger = document.activeElement
    element.showModal()
    return () => {
      element.close()
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus()
    }
  }, [])

  return (
    <dialog ref={dialog} aria-label={label} className={className}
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
