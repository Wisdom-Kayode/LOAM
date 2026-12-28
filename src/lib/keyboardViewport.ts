export function keepFocusedFieldVisible() {
  const viewport = window.visualViewport
  if (!viewport) return
  let frame = 0
  const update = () => {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(() => {
      const root = document.documentElement
      const field = document.activeElement
      const editing = field instanceof HTMLElement &&
        field.matches('input:not([type=checkbox]):not([type=radio]):not([type=range]),textarea,[contenteditable="true"]')
      const inset = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop)
      const keyboard = editing && viewport.scale === 1 && window.innerHeight - viewport.height > 100
      if (!keyboard) {
        root.removeAttribute('data-keyboard-visible')
        return
      }
      root.style.setProperty('--loam-visible-height', viewport.height + 'px')
      root.style.setProperty('--loam-keyboard-inset', inset + 'px')
      root.toggleAttribute('data-keyboard-visible', true)
      const bounds = field.getBoundingClientRect()
      if (bounds.bottom > viewport.offsetTop + viewport.height - 12 || bounds.top < viewport.offsetTop) {
        field.scrollIntoView({ block: 'center', inline: 'nearest' })
      }
    })
  }
  viewport.addEventListener('resize', update)
  viewport.addEventListener('scroll', update)
  document.addEventListener('focusin', update)
  document.addEventListener('focusout', update)
}
