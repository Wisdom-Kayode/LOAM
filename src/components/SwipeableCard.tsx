import { Icon } from './Icon'
import { useRef,useState } from 'react'


export function SwipeableCard({
  children,
  onSwipeLeft,
  onSwipeRight,
  leftLabel = 'Delete',
  rightLabel = 'Prioritize',
}: {
  children: React.ReactNode
  onSwipeLeft?: () => void
  onSwipeRight?: () => void
  leftLabel?: string
  rightLabel?: string
}) {
  const [offsetX, setOffsetX] = useState(0)
  const startX = useRef(0)
  const isDragging = useRef(false)

  const handleTouchStart = (e: React.TouchEvent | React.MouseEvent) => {
    if (e.target instanceof Element && e.target.closest('.loam-recording-player')) return
    isDragging.current = true
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX
    startX.current = clientX
  }

  const handleTouchMove = (e: React.TouchEvent | React.MouseEvent) => {
    if (!isDragging.current) return
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX
    const diff = clientX - startX.current
    // Constrain offset
    if (Math.abs(diff) < 140) {
      setOffsetX(diff)
    }
  }

  const handleTouchEnd = () => {
    if (!isDragging.current) return
    isDragging.current = false
    if (offsetX < -65 && onSwipeLeft) {
      onSwipeLeft()
    } else if (offsetX > 65 && onSwipeRight) {
      onSwipeRight()
    }
    setOffsetX(0)
  }

  return (
    <div className="swipe-item-wrapper">
      {/* Right Reveal (Delete) */}
      {offsetX < 0 && <div className="swipe-action-reveal-right" aria-hidden="true">
        <Icon name="delete" className="text-title-md mr-1" />
        {leftLabel}
      </div>}

      {/* Left Reveal (Prioritize/Pin) */}
      {offsetX > 0 && <div className="swipe-action-reveal-left" aria-hidden="true">
        <Icon name="push_pin" className="text-title-md mr-1" />
        {rightLabel}
      </div>}

      <div
        className="swipe-content"
        style={{ transform: `translateX(${offsetX}px)` }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={() => { isDragging.current = false; setOffsetX(0) }}
        onMouseDown={handleTouchStart}
        onMouseMove={handleTouchMove}
        onMouseUp={handleTouchEnd}
        onMouseLeave={handleTouchEnd}
      >
        {children}
      </div>
    </div>
  )
}
