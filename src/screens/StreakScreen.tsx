import { Icon } from '../components/Icon'
import { useMemo } from 'react'
import type {
Idea,
Profile
} from '../types'

import { localDate,publishingRhythm,weekStart } from '../lib/planning'

export function StreakScreen({
  profile,
  ideas,
  onToggleFreeze,
  onSetGoal,
}: {
  profile: Profile
  ideas: Idea[]
  onToggleFreeze: () => void
  onSetGoal: (goal: number) => void
}) {
  const freezeUsed = profile.frozenWeeks?.includes(localDate(weekStart())) ?? false

  // Ideas actually posted on scheduled posting days
  const postedIdeas = useMemo(() => {
    return ideas.filter((i) => i.status === 'posted')
  }, [ideas])

  // Count scheduled posts on rhythm
  const { thisWeek: scheduledFulfillments, streak } = publishingRhythm(ideas, profile.weeklyGoal, profile.frozenWeeks)


  return (
    <>
      {/* Page Header */}
      <section className="stagger-1 flex flex-col gap-gutter-xs">
        <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant">
          {profile.weeklyGoal} posts per week
        </span>
        <h1 className="font-headline text-display-lg-mobile text-light-on-surface dark:text-dark-on-surface">
          Streak
        </h1>
      </section>

      <section className="loam-feature flex min-h-40 items-center justify-between gap-4">
        <div className="grid gap-2">
          <p className="text-label-sm opacity-80">Current streak</p>
          <div className="flex items-baseline gap-2"><strong className="loam-large-number">{streak}</strong> weeks</div>
          <p className="opacity-85">You posted {scheduledFulfillments} {scheduledFulfillments === 1 ? 'time' : 'times'} this week.</p>
        </div>
        <Icon name="local_fire_department" className="loam-fire text-5xl" />
      </section>
      <section className="loam-tile grid gap-3">
        <h2 className="loam-muted text-label-sm">Last 7 days</h2>
        <ol className="grid grid-cols-7 gap-1">
          {Array.from({ length: 7 }, (_, index) => {
            const day = new Date()
            day.setDate(day.getDate() - (6 - index))
            const key = localDate(day)
            const posted = postedIdeas.some((idea) => (idea.postedAt || idea.scheduledFor) === key)
            return <li key={key} className="loam-day" data-posted={posted}
              aria-label={`${day.toLocaleDateString('en', { weekday: 'long' })}, ${posted ? 'posted' : 'no posts'}`}>
              {day.toLocaleDateString('en', { weekday: 'narrow' })}
            </li>
          })}
        </ol>
      </section>
      {/* Freeze Credits Card */}
      <article className="loam-tile loam-variant flex flex-col gap-gutter-md">
        <header className="flex items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm">
            <Icon name="ac_unit" className="text-title-lg text-light-tertiary dark:text-dark-tertiary" />
            <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">Freeze credits</h2>
          </div>
          <span className="font-mono text-mono-sm text-light-tertiary dark:text-dark-tertiary tabular-nums">
            {profile.freezeCredits} of {profile.totalFreezes} left
          </span>
        </header>

        <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
          Pause your posting rhythm for a busy shoot or rest day without breaking your posting streak.
        </p>

        <footer className="pt-gutter-sm border-t border-light-outline-variant/50 dark:border-dark-outline-variant/50 flex items-center justify-between">
          <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Pause this week
          </span>
          <button
            type="button"
            className="tap-feedback px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md text-light-on-surface dark:text-dark-on-surface transition-transform duration-state-change ease-state-change"
            disabled={!freezeUsed && profile.freezeCredits <= 0}
            onClick={onToggleFreeze}
          >
            <span>{freezeUsed ? 'Rhythm paused · Undo' : 'Use freeze credit'}</span>
          </button>
        </footer>
      </article>
      <section className="loam-tile grid gap-3">
        <div className="loam-screen-header"><h2 className="text-title-md">Posting rhythm</h2>
          <span className="loam-muted">{profile.weeklyGoal} posts / week</span></div>
        <div className="loam-rhythm">
          {([[2, 'Relaxed'], [4, 'Balanced'], [7, 'Daily']] as const).map(([goal, label]) => (
            <button type="button" key={goal} aria-pressed={profile.weeklyGoal === goal} onClick={() => onSetGoal(goal)}>{label}</button>
          ))}
        </div>
      </section>
      {/* Scheduled Posts Log */}
      <section className="stagger-2 flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Publishing history
          </span>
        </div>

        {!postedIdeas.length && <p className="loam-muted">Posts appear here when you mark them as posted.</p>}
        {postedIdeas.map((idea) => (
          <article
            key={idea.id}
            className="card card-elevated p-3 border-l-4 border-l-emerald-600 flex items-center justify-between gap-3"
          >
            <div className="flex flex-col gap-0.5">
              <span className="font-mono text-[10px] text-emerald-700 dark:text-emerald-400 font-semibold uppercase">
                {idea.scheduledFor ? `Scheduled: ${idea.scheduledFor}` : 'Completed'}
              </span>
              <h3 className="font-title text-title-md">{idea.title}</h3>
              <p className="font-body text-body-sm text-light-on-surface-variant line-clamp-1">{idea.note}</p>
            </div>
            <span className="badge-green px-2 py-0.5 rounded text-[10px] font-mono shrink-0">
              POSTED
            </span>
          </article>
        ))}
      </section>

    </>
  )
}
