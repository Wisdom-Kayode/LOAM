import { scheduledTimeLabel } from '../lib/reminders'
import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { Idea, ScheduledPost } from '../types'
import { PlanDateModal } from '../components/PlanDateModal'
import { SwipeableCard } from '../components/SwipeableCard'
import { getEventUrgency, getUrgencyBadge, localDate } from '../lib/planning'

const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export function CalendarScreen({
  ideas, draftPrefix, onCapture, onSelectIdea, onScheduleIdea, onSwipeComplete, onSwipeDelete,
}: {
  onCapture: () => void
  ideas: Idea[]
  draftPrefix: string
  onSelectIdea: (idea: Idea) => void
  onScheduleIdea: (date: string, ideaOrNew: ScheduledPost) => void
  onSwipeComplete: (id: string) => void
  onSwipeDelete: (id: string) => void
}) {
  const [monthDate, setMonthDate] = useState(() => new Date())
  const [selectedDate, setSelectedDate] = useState<string>()
  const year = monthDate.getFullYear()
  const month = monthDate.getMonth()
  const today = localDate()
  const monthName = monthDate.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
  const blankDays = (new Date(year, month, 1).getDay() + 6) % 7
  const days = new Date(year, month + 1, 0).getDate()
  const scheduled = ideas.filter((idea) => idea.scheduledFor)
    .sort((a, b) => (a.scheduledFor ?? '').localeCompare(b.scheduledFor ?? ''))

  return (
    <>
      <header className="loam-screen-header"><h1>Calendar</h1><button type="button" className="loam-primary-button" onClick={onCapture} aria-label="Capture a new idea">+ Capture</button></header>
      <section className="loam-tile loam-calendar-panel" aria-label="Publishing calendar">
        <div className="loam-screen-header">
          <h2 className="text-title-md" aria-live="polite">{monthName}</h2>
          <div className="flex gap-1">
            <button type="button" aria-label="Previous month" className="loam-icon-button"
              onClick={() => setMonthDate(new Date(year, month - 1, 1))}><ChevronLeft size={20} aria-hidden="true" /></button>
            <button type="button" aria-label="Next month" className="loam-icon-button"
              onClick={() => setMonthDate(new Date(year, month + 1, 1))}><ChevronRight size={20} aria-hidden="true" /></button>
          </div>
        </div>
        <div className="loam-calendar-days">
          {weekdays.map((day) => <span key={day} className="loam-muted text-label-sm">{day}</span>)}
          {Array.from({ length: blankDays }, (_, index) => <span key={'blank-' + index} />)}
          {Array.from({ length: days }, (_, index) => {
            const date = new Date(year, month, index + 1)
            const key = localDate(date)
            const entries = scheduled.filter((idea) => idea.scheduledFor === key)
            const label = date.toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })
            return <button key={key} type="button" aria-current={key === today ? 'date' : undefined}
              aria-label={label + (entries.length ? ', ' + entries.length + ' scheduled' : '')} onClick={() => setSelectedDate(key)}>
              <span>{index + 1}</span>
              <span className="loam-calendar-dots" aria-hidden="true">
                {entries.slice(0, 3).map((idea) => <i key={idea.id} className={getUrgencyBadge(getEventUrgency(idea)).dotClass} />)}
              </span>
            </button>
          })}
        </div>
      </section>

      <section className="grid gap-3" aria-label="Scheduled releases">
        <h2 className="text-title-md">Scheduled releases</h2>
        {!scheduled.length && <div className="loam-tile"><p>Nothing scheduled yet. Plan your next release.</p><button type="button" className="loam-inverse-button" onClick={() => setSelectedDate(today)}>Plan a release</button></div>}
        {scheduled.map((idea) => {
          const badge = getUrgencyBadge(getEventUrgency(idea))
          const start = idea.scheduledFor ?? ''
          return (
            <SwipeableCard key={idea.id} onSwipeLeft={() => onSwipeDelete(idea.id)}
              onSwipeRight={idea.status === 'posted' ? undefined : () => onSwipeComplete(idea.id)} leftLabel="Trash" rightLabel="Publish">
              <article className="loam-tile grid gap-2">
                <button type="button" className="loam-post-row" onClick={() => onSelectIdea(idea)}>
                  <span className="loam-post-copy"><strong>{idea.title}</strong>
                    <span className="loam-muted">{new Date(start + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                      {' at ' + scheduledTimeLabel(idea)}</span></span>
                  <span className={'loam-badge ' + badge.badgeClass}>{badge.label}</span>
                </button>
                {idea.status !== 'posted' && <button type="button" className="loam-action-chip justify-self-start"
                  onClick={() => onSwipeComplete(idea.id)}>Mark as published</button>}
              </article>
            </SwipeableCard>
          )
        })}
      </section>
      {selectedDate && <PlanDateModal date={selectedDate} ideas={ideas} draftKey={draftPrefix + ':release-draft:' + selectedDate} onClose={() => setSelectedDate(undefined)}
        onScheduleIdea={(selected) => {
          onScheduleIdea(selectedDate, selected)
          setSelectedDate(undefined)
        }} />}
    </>
  )
}
