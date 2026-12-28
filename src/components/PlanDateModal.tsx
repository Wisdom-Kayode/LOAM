import { MinutePicker } from './MinutePicker'
import { useRef, useState } from 'react'
import type { Idea, ScheduledPost } from '../types'
import { Icon } from './Icon'
import { Modal } from './Modal'
import { ideaPickerLabels } from '../lib/ideaTitles'
import { reminderTimeLabel, scheduleZoneLabel } from '../lib/reminders'
import './PlanDateModal.css'

export function PlanDateModal({ date, ideas, draftKey, onClose, onScheduleIdea }: {
  date: string
  ideas: Idea[]
  draftKey: string
  onClose: () => void
  onScheduleIdea: (post: ScheduledPost) => void
}) {
  const availableIdeas = ideas.filter((idea) => idea.status !== 'posted')
  const pickerLabels = ideaPickerLabels(availableIdeas.map(idea => idea.title))
  const [draft, setDraft] = useState(() => {
    const initial = { mode: availableIdeas.length ? 'pick' : 'new', ideaId: availableIdeas[0]?.id ?? '', title: '', note: '', time: undefined as string | undefined }
    try {
      const saved = JSON.parse(sessionStorage.getItem(draftKey) ?? 'null')
      if (saved && typeof saved.title === 'string' && typeof saved.note === 'string') {
        return { ...initial, title: saved.title, note: saved.note,
          mode: saved.mode === 'pick' && availableIdeas.length ? 'pick' : 'new',
          ideaId: availableIdeas.some(idea => idea.id === saved.ideaId) ? String(saved.ideaId) : initial.ideaId,
          time: typeof saved.time === 'string' ? saved.time : undefined }
      }
    } catch { /* Keep the form usable when draft storage is unavailable. */ }
    return initial
  })
  const { mode, ideaId, title, note, time } = draft
  const submitted = useRef(false)
  const [draftError, setDraftError] = useState(false)
  function change(patch: Partial<typeof draft>) {
    const next = { ...draft, ...patch }
    setDraft(next)
    try { sessionStorage.setItem(draftKey, JSON.stringify(next)); setDraftError(false) }
    catch { setDraftError(true) }
  }
  const picked = availableIdeas.find((idea) => idea.id === ideaId)
  const scheduledTime = time ?? (mode === 'pick' ? picked?.scheduledTime : '') ?? ''
  const dateLabel = new Date(date + 'T12:00:00').toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })

  return (
    <Modal label="Plan a release" className="loam-modal loam-plan-modal" onClose={onClose}>
      <form className="loam-plan-form" onSubmit={(event) => {
        event.preventDefault()
        if (submitted.current || (mode === 'pick' ? !picked : !title.trim())) return
        submitted.current = true
        onScheduleIdea(mode === 'pick' && picked ? { ideaId: picked.id, time: scheduledTime }
          : { title: title.trim(), note, time: scheduledTime })
        try { sessionStorage.removeItem(draftKey) } catch { /* The release already saved. */ }
      }}>
        <header className="loam-plan-header">
          <div><h2>Plan a release</h2><p className="loam-muted">{dateLabel}</p></div>
          <button type="button" onClick={onClose} aria-label="Close scheduling" className="loam-icon-button">
            <Icon name="close" />
          </button>
        </header>
        {availableIdeas.length > 0 && <div className="loam-plan-modes" aria-label="Release source">
          <button type="button" aria-pressed={mode === 'pick'} onClick={() => change({ mode: 'pick', time: undefined })}>Use an idea</button>
          <button type="button" aria-pressed={mode === 'new'} onClick={() => change({ mode: 'new', time: undefined })}>New release</button>
        </div>}
        {mode === 'pick' ? (
          <label className="loam-plan-field">Idea
            <select value={ideaId} onChange={(event) => change({ ideaId: event.target.value, time: undefined })}>
              {availableIdeas.map((idea, index) => <option key={idea.id} value={idea.id}>{pickerLabels[index]}</option>)}
            </select>
          </label>
        ) : <>
          <label className="loam-plan-field">Release title
            <input type="text" maxLength={200} placeholder="What are you sharing?" value={title} onChange={(event) => change({ title: event.target.value })} />
          </label>
          <label className="loam-plan-field">Notes or hook (optional)
            <textarea rows={2} value={note} onChange={(event) => change({ note: event.target.value })} />
          </label>
        </>}
        <div className="loam-plan-options">
          <div className="loam-plan-field">Time (optional)
            <MinutePicker value={scheduledTime} onChange={time => change({ time })} />
          </div>
          <p className="loam-plan-reminder">Reminders the day before and at {reminderTimeLabel(scheduledTime)} ({scheduleZoneLabel()}).</p>
        </div>
        {draftError && <p role="alert">This browser could not keep your draft. Copy your notes before closing.</p>}
        <button className="loam-primary-button" type="submit" disabled={mode === 'pick' ? !picked : !title.trim()}>Schedule release</button>
      </form>
    </Modal>
  )
}
