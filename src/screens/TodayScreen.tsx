import { useState } from 'react'
import { Icon } from '../components/Icon'

import type { Idea, Profile, Status } from '../types'



import { getEventUrgency, getUrgencyBadge, localDate, publishingRhythm } from '../lib/planning'



export function TodayScreen({

  profile, ideas, onCapture, onSelectIdea, onOpenClaude, onOpenRhythm, onOpenIdeas, onToggleIdeaStatus,

}: {

  profile: Profile

  ideas: Idea[]

  onCapture: () => void

  onSelectIdea: (idea: Idea) => void

  onOpenClaude: () => void

  onOpenRhythm: () => void

  onOpenIdeas: () => void



  onToggleIdeaStatus: (id: string, status: Status) => void

}) {

  const [shortSession, setShortSession] = useState(false)
  const today = localDate()

  const next = ideas.find((idea) => idea.status !== 'posted' && Boolean(idea.nextStep))
    ?? ideas.find((idea) => idea.scheduledFor === today && idea.status !== 'posted')

    ?? ideas.find((idea) => idea.status === 'scripted')

    ?? ideas.find((idea) => idea.status !== 'posted')

  const rhythm = publishingRhythm(ideas, profile.weeklyGoal, profile.frozenWeeks)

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



      <section className="loam-tile loam-today-feature">

        <p className="loam-focus-label">{!next ? 'Start something new' : next.scheduledFor === today ? 'On your schedule today' : next.isPinned ? 'Pinned idea' : next.status === 'scripted' ? 'Ready to film' : 'Continue developing'}</p>

        <button type="button" className="loam-text-button" aria-pressed={shortSession} onClick={() => setShortSession(!shortSession)}>I have five minutes</button>
        <h2>{next?.title || 'What are you working on?'}</h2>

        {next && <p className="loam-resume">Next: {shortSession ? (!next.hook ? 'Try writing one opening sentence.' : 'Add one concrete example to your notes.') : next.nextStep || (next.status === 'scripted' ? 'Review your script and prepare your first take.' : 'Choose the one thing you want your audience to remember.')}</p>}
        {next?.note ? <p className="line-clamp-3">{next.note}</p> : !next && <p>Save an idea, a hook, or a voice note to start your next post.</p>}

        <div className="flex flex-wrap gap-2">

          <button type="button" className="loam-inverse-button" onClick={next ? () => onSelectIdea(next) : onCapture}>

            <Icon name={next ? 'edit_note' : 'add'} />

            {next ? 'Continue this idea' : 'Capture idea'}

          </button>

          {next && <>

            <button type="button" className="loam-feature-button" onClick={onCapture}>New idea</button>

            {(next.status === 'scripted' || next.status === 'posted') && <button type="button" className="loam-feature-button"

              onClick={() => onToggleIdeaStatus(next.id, next.status === 'posted' ? 'scripted' : 'posted')}>

              {next.status === 'posted' ? 'Undo posted' : 'Mark as posted'}

            </button>}

          </>}

        </div>

      </section>



      {ideas.filter((idea) => !idea.isDeleted && idea.status !== 'posted' && idea.reminderAt && new Date(idea.reminderAt).getTime() <= Date.now()).map((idea) => <button key={idea.id} type="button" className="loam-tile text-left" onClick={() => onSelectIdea(idea)}><strong>Ready to return to {idea.title}?</strong><p>{idea.nextStep || 'Choose one small step to move this forward.'}</p></button>)}

      {upcoming.length > 0 && <section className="grid gap-2" aria-label="Upcoming posts">

        <h2 className="text-title-md">Posting schedule</h2>

        {upcoming.map(({ idea, urgency }) => (

          <button key={idea.id} type="button" className="loam-tile loam-screen-header text-left" onClick={() => onSelectIdea(idea)}>

            <span><strong>{idea.title}</strong><br /><span className="loam-muted">{idea.scheduledFor}{idea.scheduledTime && ' at ' + idea.scheduledTime}</span></span>

            <span className={'loam-badge ' + getUrgencyBadge(urgency).badgeClass}>{getUrgencyBadge(urgency).label}</span>

          </button>

        ))}

      </section>}



      <section className="loam-bento" aria-label="Studio activity">

        {profile.showStreak !== false && <button type="button" className="loam-tile loam-metric" onClick={onOpenRhythm}>

          <span>Publishing streak <Icon name="local_fire_department" className="loam-fire" /></span>

          <div><strong>{rhythm.streak}</strong><p>{rhythm.streak === 1 ? 'week' : 'weeks'} in a row</p></div>

        </button>}

        <button type="button" className="loam-tile loam-metric" onClick={onOpenIdeas}>

          <span>Idea bank <Icon name="lightbulb" className="loam-amber" /></span>

          <div><strong>{ideas.length}</strong><p>{count('scripted')} ready to film</p></div>

        </button>

      </section>



      {profile.morningNudge && <section className="loam-tile grid gap-2">

        <div className="loam-screen-header"><h2 className="text-title-md">Weekly goal</h2><span>{rhythm.thisWeek} of {profile.weeklyGoal} posted</span></div>

        <progress className="loam-progress" aria-label="Weekly publishing goal" max={profile.weeklyGoal} value={Math.min(rhythm.thisWeek, profile.weeklyGoal)} />

      </section>}



      {resurfaced && <button type="button" className="loam-tile loam-screen-header text-left" onClick={() => onSelectIdea(resurfaced)}>

        <span><span className="loam-muted">Revisit an idea</span><br /><strong>{resurfaced.title}</strong></span>

        <Icon name="arrow_forward" />

      </button>}



      {next && <button type="button" className="loam-inverse-button self-start" onClick={onOpenClaude}>Open AI helper</button>}

    </>

  )

}
