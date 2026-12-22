import { reminderDateTime, remindersFor } from '../lib/reminders'
import { MonthlyChart } from '../components/MonthlyRhythm'
import { monthlyRhythm } from '../lib/monthlyRhythm'
import { Pause, Play, Flame, Mic, Pencil, Upload } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { recentFirst } from '../lib/ideaOrder'
import { Icon } from '../components/Icon'

import type { Idea, Profile, Status } from '../types'



import { getEventUrgency, getUrgencyBadge, publishingRhythm } from '../lib/planning'



export function TodayScreen({

  profile, ideas, onCapture, onImport, onSelectIdea, onOpenRhythm, onOpenIdeas, onToggleIdeaStatus,

}: {

  profile: Profile

  ideas: Idea[]

  onCapture: (voice?: boolean) => void
  onImport: (idea: Partial<Idea>) => void

  onSelectIdea: (idea: Idea) => void



  onOpenRhythm: () => void

  onOpenIdeas: () => void



  onToggleIdeaStatus: (id: string, status: Status) => void

}) {

  const filePicker = useRef<HTMLInputElement>(null)
  const [fileError, setFileError] = useState('')
  const [slide, setSlide] = useState(0)
  const start = useRef<{x:number, y:number} | null>(null)
  const unfinished = ideas.filter(idea => idea.status !== 'posted').sort(recentFirst)
  const slides = profile.resurfaceSeeds === false ? unfinished.slice(0, 1) : unfinished
  const [paused, setPaused] = useState(false)
  const index = slide < slides.length ? slide : 0
  const next = slides[index]
  const firstDot = Math.max(0, Math.min(index - 2, slides.length - 5))
  useEffect(() => {
    if (paused || slides.length < 2) return
    let timer: number
    const due = Date.now() + 60000
    function advance() {
      window.clearTimeout(timer)
      if (document.hidden) return
      const remaining = due - Date.now()
      if (remaining > 0) {
        timer = window.setTimeout(advance, remaining)
        return
      }
      const blocked = document.querySelector('dialog[open], [role="dialog"]:not([aria-hidden="true"])')
      if (start.current || blocked?.getClientRects().length ||
          document.querySelector('.loam-today-feature .resume-action:focus-visible')) {
        timer = window.setTimeout(advance, 1000)
        return
      }
      setSlide((index + 1) % slides.length)
    }
    advance()
    document.addEventListener('visibilitychange', advance)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', advance)
    }
  }, [index, next?.id, paused, slides.length])

  function move(direction: number) {
    if (slides.length > 1) setSlide((index + direction + slides.length) % slides.length)
  }

  const rhythm = publishingRhythm(ideas, profile)

  const comparison = monthlyRhythm(ideas, profile)
  const upcoming = ideas

    .map((idea) => ({ idea, urgency: getEventUrgency(idea) }))

    .filter(({ urgency }) => urgency === 'due' || urgency === 'approaching' || urgency === 'missed')

    .sort((a, b) => (a.idea.scheduledFor ?? '').localeCompare(b.idea.scheduledFor ?? ''))

  const count = (status: Status) => ideas.filter((idea) => idea.status === status).length



  return (

    <>

      <header className="loam-screen-header loam-home-greeting">

        <div className="flex items-center gap-3">



          <div><h1>{profile.studioName?.trim() || `Good ${new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 18 ? 'afternoon' : 'evening'}${profile.name ? ', ' + profile.name : ''}`}</h1><p className="loam-muted">{new Intl.DateTimeFormat('en', { weekday: 'long', month: 'short', day: 'numeric' }).format(new Date())}</p></div>

        </div>



      </header>



      {profile.showStreak !== false && <section className="rhythm-preview" aria-label="Publishing Rhythm preview">
        <button type="button" className="loam-tile" onClick={onOpenRhythm}>
          <span><Flame size={16} aria-hidden="true" /><span className="loam-sr-only">Publishing Rhythm </span>Streak</span>
          <strong>{rhythm.streak} {rhythm.streak === 1 ? 'week' : 'weeks'}</strong>
          <small>{rhythm.thisWeek}/{profile.weeklyGoal} published this week</small>
        </button>
        <button type="button" className="loam-tile" onClick={onOpenRhythm}>
          <span>Monthly performance</span>
          <strong>{comparison.current.score}<small>/100</small></strong>
          <MonthlyChart comparison={comparison} compact />
        </button>
      </section>}
      <section className="loam-tile loam-today-feature" aria-label="Ideas to continue"
        onClick={event => {
          if ((event.target as Element).closest('button:not(.resume-action)')) return
          if (next) onSelectIdea(next)
          else onCapture()
        }}
        onTouchStart={event => {
          const touch = event.touches[0]
          start.current = event.touches.length === 1 ? {x: touch.clientX, y: touch.clientY} : null
        }}
        onTouchCancel={() => { start.current = null }}
        onTouchEnd={event => {
          if (!start.current) return
          const touch = event.changedTouches[0]
          const dx = touch.clientX - start.current.x
          const dy = touch.clientY - start.current.y
          start.current = null
          if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) move(dx < 0 ? 1 : -1)
        }}>
        <button type="button" className="resume-action" onKeyDown={event => {
          if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
            event.preventDefault()
            move(event.key === 'ArrowRight' ? 1 : -1)
          }
        }}>
          <span className="loam-focus-label">{index ? 'Revisit an idea' : next ? 'Pick up where you left off' : 'Start something new'}</span>
          <span className="line-clamp-2">{next?.title || 'What are you working on?'}</span>
        </button>
        {next?.nextStep && <p className="loam-resume line-clamp-2">Next: {next.nextStep}</p>}
        {(slides.length > 1 || next?.status === 'scripted') && <div className="resume-options">
          {next?.status === 'scripted' && <button type="button" className="loam-action-chip" onClick={() => onToggleIdeaStatus(next.id, 'posted')}>Mark as published</button>}
          {slides.length > 1 && <div className="idea-pager">
            {slides.slice(firstDot, firstDot + 5).map((item, offset) => (
              <button type="button" key={item.id} aria-label={`Show idea ${firstDot + offset + 1} of ${slides.length}`}
                aria-current={item.id === next.id ? 'true' : undefined} onClick={() => setSlide(firstDot + offset)} />
            ))}
            <span className="loam-sr-only">{index + 1} of {slides.length}</span>
            <button type="button" aria-label={paused ? 'Resume rotation' : 'Pause rotation'} onClick={() => setPaused(!paused)}>
              {paused ? <Play size={15}/> : <Pause size={15}/>}
            </button>
          </div>}
        </div>}
      </section>
      <section className="quick-actions" aria-label="Capture options">
        <button type="button" aria-label="Capture a new idea" data-tour="capture" onClick={() => onCapture()}><Pencil />New idea</button>
        <button type="button" onClick={() => onCapture(true)}><Mic />Record</button>
        <button type="button" onClick={() => filePicker.current?.click()}><Upload />Import</button>
        <input hidden ref={filePicker} type="file" accept=".txt,.md" aria-label="Import text or Markdown" onChange={async event => {
          const file = event.currentTarget.files?.[0]
          event.currentTarget.value = ''
          if (!file) return
          setFileError('')
          try {
            if (!/\.(txt|md)$/i.test(file.name) || file.size > 100000) throw new Error()
            const note = await file.text()
            if (!note.trim() || note.includes('\0')) throw new Error()
            onImport({ title: file.name.replace(/\.[^.]+$/, '').slice(0,200), note })
          } catch { setFileError('Choose a nonempty .txt or .md file up to 100 KB.') }
        }} />
      </section>
      {fileError && <p role="alert">{fileError}</p>}

      {ideas.filter((idea) => remindersFor(idea).some(alert => alert.at <= Date.now())).map((idea) => <button key={idea.id} type="button" className="loam-tile text-left" onClick={() => onSelectIdea(idea)}><strong>{idea.title}</strong><p>{'Due ' + reminderDateTime(remindersFor(idea)[0].due)}</p></button>)}

      {upcoming.length > 0 && <section className="grid gap-2" aria-label="Upcoming posts">

        <h2 className="text-title-md">Posting schedule</h2>

        {upcoming.map(({ idea, urgency }) => (

          <button key={idea.id} type="button" className="loam-tile loam-post-row" onClick={() => onSelectIdea(idea)}>

            <span className="loam-post-copy"><strong>{idea.title}</strong><span className="loam-muted">{idea.scheduledFor}{idea.scheduledTime && ' at ' + idea.scheduledTime?.slice(0,5)}</span></span>

            <span className={'loam-badge ' + getUrgencyBadge(urgency).badgeClass}>{getUrgencyBadge(urgency).label}</span>

          </button>

        ))}

      </section>}



      <button type="button" className="loam-tile loam-idea-overview" onClick={onOpenIdeas}>
        <Icon name="lightbulb" className="loam-idea-overview-icon" />
        <span className="loam-idea-overview-text">
          <strong>Idea Bank</strong>
          <span>{ideas.length} {ideas.length === 1 ? 'idea' : 'ideas'} <span aria-hidden="true">·</span> {count('scripted')} draft{count('scripted') === 1 ? '' : 's'} ready</span>
        </span>
        <Icon name="arrow_forward" />
      </button>






    </>

  )

}
