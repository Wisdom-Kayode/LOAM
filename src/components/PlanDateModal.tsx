import { useState } from 'react'
import type { Idea, ScheduledPost } from '../types'
import { Icon } from './Icon'
import { Modal } from './Modal'
import './PlanDateModal.css'

export function PlanDateModal({ date, ideas, onClose, onScheduleIdea }: {
  date: string
  ideas: Idea[]
  onClose: () => void
  onScheduleIdea: (post: ScheduledPost) => void
}) {
  const availableIdeas = ideas.filter((idea) => idea.status !== 'posted')
  const [mode, setMode] = useState<'pick' | 'new'>(availableIdeas.length ? 'pick' : 'new')
  const [ideaId, setIdeaId] = useState(availableIdeas[0]?.id ?? '')
  const [title, setTitle] = useState('')
  const [note, setNote] = useState('')
  const [time, setTime] = useState<string>()
  const [reminder, setReminder] = useState(false)
  const picked = availableIdeas.find((idea) => idea.id === ideaId)
  const scheduledTime = time ?? (mode === 'pick' ? picked?.scheduledTime : '') ?? ''
  const dateLabel = new Date(date + 'T12:00:00').toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })

  return (
    <Modal label="Schedule a post" className="loam-modal loam-plan-modal" onClose={onClose}>
      <form className="loam-plan-form" onSubmit={(event) => {
        event.preventDefault()
        const reminderAt = reminder ? date + 'T' + (scheduledTime || '00:00') : undefined
        if (mode === 'pick') {
          if (picked) onScheduleIdea({ ideaId: picked.id, time: scheduledTime, reminderAt })
        } else if (title.trim()) onScheduleIdea({ title: title.trim(), note, time: scheduledTime, reminderAt })
      }}>
        <header className="loam-plan-header">
          <div><h2>Schedule a post</h2><p className="loam-muted">{dateLabel}</p></div>
          <button type="button" onClick={onClose} aria-label="Close scheduling" className="loam-icon-button">
            <Icon name="close" />
          </button>
        </header>
        {availableIdeas.length > 0 && <div className="loam-plan-modes" aria-label="Post source">
          <button type="button" aria-pressed={mode === 'pick'} onClick={() => { setMode('pick'); setTime(undefined) }}>Use an idea</button>
          <button type="button" aria-pressed={mode === 'new'} onClick={() => { setMode('new'); setTime(undefined) }}>New post</button>
        </div>}
        {mode === 'pick' ? (
          <label className="loam-plan-field">Idea
            <select value={ideaId} onChange={(event) => { setIdeaId(event.target.value); setTime(undefined) }}>
              {availableIdeas.map((idea) => <option key={idea.id} value={idea.id}>{idea.title || 'Untitled idea'}</option>)}
            </select>
          </label>
        ) : <>
          <label className="loam-plan-field">Post title
            <input type="text" maxLength={200} placeholder="What are you posting?" value={title} onChange={(event) => setTitle(event.target.value)} />
          </label>
          <label className="loam-plan-field">Notes or hook (optional)
            <textarea rows={2} value={note} onChange={(event) => setNote(event.target.value)} />
          </label>
        </>}
        <div className="loam-plan-options">
          <label className="loam-plan-field">Time (optional)
            <input type="time" value={scheduledTime}
              onChange={(event) => setTime(event.target.value)} />
          </label>
          <label className="loam-plan-reminder"><input type="checkbox" checked={reminder}
            onChange={(event) => setReminder(event.target.checked)} /> Remind me in LOAM</label>
        </div>
        <button className="loam-primary-button" type="submit" disabled={mode === 'pick' ? !picked : !title.trim()}>Schedule post</button>
      </form>
    </Modal>
  )
}
