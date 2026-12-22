import { Icon } from '../components/Icon'
import { useState } from 'react'
import type { Idea, Status } from '../types'
import { SwipeableCard } from '../components/SwipeableCard'
import { RecordingPlayer } from '../components/RecordingPlayer'
import './IdeasScreen.css'
import { recentFirst } from '../lib/ideaOrder'

const stages: { id: Status; label: string }[] = [
  { id: 'seed', label: 'Seeds' },
  { id: 'sprouting', label: 'Drafting' },
  { id: 'scripted', label: 'Draft ready' },
  { id: 'posted', label: 'Published' },
]

export function IdeasScreen({
  order, onOrder,
  ideas, onSelectIdea, onNewSeed, onSwipeDelete, onSwipePrioritize, onOpenTrash,
}: {
  ideas: Idea[]
  order: 'newest' | 'oldest'
  onOrder: (order: 'newest' | 'oldest') => void
  onSelectIdea: (idea: Idea) => void
  onNewSeed: () => void
  onSwipeDelete: (id: string) => void
  onSwipePrioritize: (id: string) => void
  onOpenTrash: () => void
}) {
  const [stage, setStage] = useState<Status | 'all'>('all')
  const [query, setQuery] = useState('')
  const terms = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean)
  const visible = ideas.filter((idea) => (stage === 'all' || idea.status === stage) && terms.every((term) => [idea.title, idea.note, idea.hook, idea.script, idea.transcript, idea.nextStep, ...Object.values(idea.attachments ?? {}).map(a => a.kind === 'note' ? a.text : a.kind === 'file' ? a.name : ''), ...idea.tags].filter(Boolean).join(' ').toLocaleLowerCase().includes(term)))

  visible.sort((a, b) => {
    const pin = Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned))
    return pin || (order === 'oldest' ? recentFirst(b, a) : recentFirst(a, b))
  })

  return (
    <>
      <header className="loam-screen-header loam-wrap">
        <h1>Idea bank</h1>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="loam-icon-button" aria-label="Open trash" onClick={onOpenTrash}>
            <Icon name="delete" />
          </button>
          <button type="button" className="loam-primary-button" aria-label="Capture a new idea" onClick={onNewSeed}>New idea</button>
        </div>
      </header>

      <label className="loam-search">Search all your ideas
        <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search titles, notes, scripts, or tags" />
      </label>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="loam-muted" role="status">{visible.length} {visible.length === 1 ? 'idea' : 'ideas'} found</p>
        <select className="loam-action-chip" aria-label="Sort by last edit" value={order}
          onChange={event => onOrder(event.target.value === 'oldest' ? 'oldest' : 'newest')}>
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
        </select>
      </div>
      <div className="loam-stage-filter" aria-label="Idea stage" role="group">
        <button type="button" aria-pressed={stage === 'all'} onClick={() => setStage('all')}>All ideas <span>{ideas.length}</span></button>
        {stages.map(({ id, label }) => (
          <button type="button" key={id} aria-pressed={stage === id} onClick={() => setStage(id)}>
            {label} <span>{ideas.filter((idea) => idea.status === id).length}</span>
          </button>
        ))}
      </div>

      {visible.length === 0 ? <section className="loam-tile">
        <h2 className="text-title-md">{query ? 'No matching ideas' : ideas.length ? 'This stage is empty' : 'Capture your first idea'}</h2>
        <p className="loam-muted mt-1">{query ? 'Try another phrase or select All ideas.' : ideas.length ? 'Open an idea to move it to this stage.' : 'Save a title, a few notes, or a recording.'}</p>
        <button type="button" className="loam-inverse-button" onClick={query ? () => { setQuery(''); setStage('all') } : onNewSeed}>{query ? 'Clear search' : 'Capture an idea'}</button>
      </section> : <section className="loam-idea-grid" aria-label={stage === 'all' ? 'All ideas' : stages.find(({ id }) => id === stage)?.label}>
        {visible.map((idea) => {
          const note = idea.note?.trim()
          const title = idea.title?.trim() || (idea.audioRecording ? 'Untitled voice note' : 'Untitled idea')
          let preview = note ?? ''
          if (note?.toLocaleLowerCase().startsWith(title.toLocaleLowerCase())) {
            const remainder = note.slice(title.length)
            if (!remainder || /^\s/.test(remainder) || title.length >= 40) {
              preview = (remainder && !/^\s/.test(remainder) ? remainder.replace(/^\S+/, '') : remainder).trim()
            }
          }
          return (
          <SwipeableCard key={idea.id} onSwipeLeft={() => onSwipeDelete(idea.id)} onSwipeRight={() => onSwipePrioritize(idea.id)}
            leftLabel="Trash" rightLabel={idea.isPinned ? 'Unpin' : 'Pin'}>
            <article className="loam-tile loam-idea-card">
              <button type="button" className="loam-idea-summary" onClick={() => onSelectIdea(idea)}>
                <h2>{title}</h2>
                {preview && <p className="loam-idea-preview">{preview}</p>}
                {idea.nextStep && <p className="loam-idea-next"><span>Next</span> {idea.nextStep}</p>}
              </button>
              {idea.audioRecording && <RecordingPlayer key={idea.audioRecording.recordedAt} recording={idea.audioRecording} />}
              {Object.entries(idea.attachments ?? {}).map(([id,a]) => a.kind === 'voice' && <RecordingPlayer key={id} recording={a.recording} />)}
              <footer className="loam-idea-actions">
                <button type="button" className="loam-icon-button" aria-label={idea.isPinned ? 'Unpin idea' : 'Pin idea'}
                  aria-pressed={Boolean(idea.isPinned)} onClick={() => onSwipePrioritize(idea.id)}>
                  <Icon name="push_pin" />
                </button>
                <button type="button" className="loam-icon-button" aria-label="Move idea to trash" onClick={() => onSwipeDelete(idea.id)}>
                  <Icon name="delete" />
                </button>
              </footer>
            </article>
          </SwipeableCard>
        )})}
      </section>}
    </>
  )
}
