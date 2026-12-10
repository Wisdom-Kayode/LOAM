import { Icon } from './Icon'
import { Modal } from './Modal'
import { useState } from 'react'
import type {
Idea
} from '../types'


export function PlanDateModal({
  date,
  ideas,
  onClose,
  onScheduleIdea,
}: {
  date: string
  ideas: Idea[]
  onClose: () => void
  onScheduleIdea: (chosen: string | { title: string; note: string; time: string }) => void
}) {
  const unscheduledIdeas = ideas.filter((idea) => idea.status !== 'posted')
  const [mode, setMode] = useState<'pick' | 'new'>(unscheduledIdeas.length ? 'pick' : 'new')
  const [selectedIdeaId, setSelectedIdeaId] = useState(unscheduledIdeas[0]?.id ?? '')
  const [newTitle, setNewTitle] = useState('')
  const [newNote, setNewNote] = useState('')
  const [newTime, setNewTime] = useState('')
  const dateLabel = new Date(date + 'T12:00:00').toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })

  return (
    <Modal label="Schedule a post" className="loam-modal loam-plan-modal" onClose={onClose}>
      <div className="grid gap-4">
        <header className="flex items-center justify-between border-b border-light-outline-variant/40 pb-2">
          <div>
            <h2 className="text-headline-md">Schedule a post</h2>
            <p className="loam-muted">{dateLabel}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close scheduling" className="icon-btn w-8 h-8">
            <Icon name="close" className="text-title-md" />
          </button>
        </header>

        <div className="grid grid-cols-2 p-1 rounded-full bg-light-surface-container dark:bg-dark-surface-container gap-1">
          <button
            type="button"
            className={`py-1 rounded-full font-label text-label-sm ${mode === 'pick' ? 'bg-light-surface-lowest text-light-primary font-semibold shadow-sm' : ''
              }`}
            aria-pressed={mode === 'pick'}
            disabled={!unscheduledIdeas.length}
            onClick={() => setMode('pick')}
          >
            Use an idea
          </button>
          <button
            type="button"
            className={`py-1 rounded-full font-label text-label-sm ${mode === 'new' ? 'bg-light-surface-lowest text-light-primary font-semibold shadow-sm' : ''
              }`}
            aria-pressed={mode === 'new'}
            onClick={() => setMode('new')}
          >
            New post
          </button>
        </div>

        {mode === 'pick' ? (
          <div className="flex flex-col gap-3">
            <label className="flex flex-col gap-1">
              <span className="font-mono text-mono-sm text-light-on-surface-variant">Idea</span>
              <select
                className="p-2 rounded border border-light-outline-variant/60 bg-light-surface-container-low text-body-md"
                value={selectedIdeaId}
                onChange={(e) => setSelectedIdeaId(e.target.value)}
              >
                {unscheduledIdeas.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.title} ({i.status})
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="btn-primary py-2 mt-2"
              onClick={() => {
                if (selectedIdeaId) onScheduleIdea(selectedIdeaId)
              }}
            >
              Schedule post
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-2.5">
            <input
              type="text"
              aria-label="Post title"
              maxLength={200}
              placeholder="Post title"
              className="p-2 rounded border border-light-outline-variant/60 bg-light-surface-container-low text-body-md"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
            />
            <textarea
              aria-label="Notes or hook"
              placeholder="Notes or hook"
              rows={2}
              className="p-2 rounded border border-light-outline-variant/60 bg-light-surface-container-low text-body-md"
              value={newNote}
              onChange={(e) => setNewNote(e.target.value)}
            />
            <label className="flex items-center justify-between text-body-sm">
              <span className="font-mono text-mono-sm">Time (optional)</span>
              <input
                type="time"
                className="p-1 rounded border border-light-outline-variant/60 bg-light-surface-container-low font-mono"
                value={newTime}
                onChange={(e) => setNewTime(e.target.value)}
              />
            </label>
            <button
              type="button"
              className="btn-primary py-2 mt-2"
              disabled={!newTitle.trim()}
              onClick={() => {
                if (newTitle.trim()) {
                  onScheduleIdea({ title: newTitle.trim(), note: newNote, time: newTime })
                }
              }}
            >
              Schedule post
            </button>
          </div>
        )}
      </div>
    </Modal>
  )
}
