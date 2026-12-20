import { reminderDateTime, remindersFor } from '../lib/reminders'
import { MonthlyChart } from '../components/MonthlyRhythm'
import { monthlyRhythm } from '../lib/monthlyRhythm'
import { Flame, Mic, Pencil, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { Icon } from '../components/Icon'

import type { Idea, Profile, Status } from '../types'



import { getEventUrgency, getUrgencyBadge, localDate, publishingRhythm } from '../lib/planning'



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

  const [shortSession, setShortSession] = useState(false)
  const filePicker = useRef<HTMLInputElement>(null)
  const [fileError, setFileError] = useState('')
  const today = localDate()

  const next = ideas.find((idea) => idea.status !== 'posted' && Boolean(idea.nextStep))
    ?? ideas.find((idea) => idea.scheduledFor === today && idea.status !== 'posted')

    ?? ideas.find((idea) => idea.status === 'scripted')

    ?? ideas.find((idea) => idea.status !== 'posted')

  const rhythm = publishingRhythm(ideas, profile)

  const comparison = monthlyRhythm(ideas, profile)
  const upcoming = ideas

    .map((idea) => ({ idea, urgency: getEventUrgency(idea) }))

    .filter(({ urgency }) => urgency === 'due' || urgency === 'approaching' || urgency === 'missed')

    .sort((a, b) => (a.idea.scheduledFor ?? '').localeCompare(b.idea.scheduledFor ?? ''))

  const resurfaced = profile.resurfaceSeeds && ideas.find((idea) =>

    idea.id !== next?.id && idea.status === 'seed' &&

    (idea.isResurfaced || Date.now() - Date.parse(idea.createdAt) > 14 * 86400000))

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
          <small>{rhythm.thisWeek}/{profile.weeklyGoal} posts this week</small>
        </button>
        <button type="button" className="loam-tile" onClick={onOpenRhythm}>
          <span>Monthly performance</span>
          <strong>{comparison.current.score}<small>/100</small></strong>
          <MonthlyChart comparison={comparison} compact />
        </button>
      </section>}
      <section className="loam-tile loam-today-feature">
        <button type="button" className="resume-action" onClick={() => next ? onSelectIdea(next) : onCapture()}>
          <span className="loam-focus-label">{next ? 'Continue writing' : 'Start something new'}</span>
          <span className="line-clamp-2">{next?.title || 'What are you working on?'}</span>
          <Icon name="arrow_forward" />
        </button>
        {next && <div className="resume-options">
          <button type="button" className="loam-action-chip" aria-pressed={shortSession} onClick={() => setShortSession(!shortSession)}>I have five minutes</button>
          {next.status === 'scripted' && <button type="button" className="loam-action-chip" onClick={() => onToggleIdeaStatus(next.id, 'posted')}>Mark as posted</button>}
        </div>}
        {next && (shortSession || next.nextStep) && <p className="loam-resume">Next: {shortSession ? (!next.hook ? 'Try writing one opening sentence.' : 'Add one concrete example to your notes.') : next.nextStep}</p>}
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
          <span>{ideas.length} {ideas.length === 1 ? 'idea' : 'ideas'} <span aria-hidden="true">·</span> {count('scripted')} ready to film</span>
        </span>
        <Icon name="arrow_forward" />
      </button>

      {resurfaced && <button type="button" className="loam-tile loam-screen-header text-left" onClick={() => onSelectIdea(resurfaced)}>

        <span><span className="loam-muted">Revisit an idea</span><br /><strong>{resurfaced.title}</strong></span>

        <Icon name="arrow_forward" />

      </button>}





    </>

  )

}
