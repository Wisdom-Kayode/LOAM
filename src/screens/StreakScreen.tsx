import { MonthlyRhythm } from '../components/MonthlyRhythm'
import { monthlyRhythm } from '../lib/monthlyRhythm'
import { PublishingProgress } from '../components/PublishingProgress'
import { publishingRhythm } from '../lib/planning'
import type { Idea, Profile } from '../types'

function shortDate(day: string) {
  return new Date(day + 'T12:00:00').toLocaleDateString('en', { month: 'short', day: 'numeric' })
}

export function StreakScreen({ profile, ideas, onCapture, onSetGoal }: {
  profile: Profile
  ideas: Idea[]
  onCapture: () => void
  onSetGoal: (goal: number) => void
}) {
  const { thisWeek, streak, history, days, upcoming, today, hasPosts } = publishingRhythm(ideas, profile)
  return <>
    <div className="loam-screen-header">
      <h1 className="text-headline-md">Publishing Rhythm</h1>
      <button type="button" className="loam-primary-button shrink-0" onClick={onCapture} aria-label="Capture a new idea">+ Capture</button>
    </div>
    <section className="loam-tile rhythm-card" data-tour="rhythm">
      <div className="loam-screen-header">
        <span className="loam-muted">{shortDate(days[0].date)} – {shortDate(days[6].date)}</span>
        <label>Weekly goal <input type="number" min="1" max="99" value={profile.weeklyGoal}
          onChange={e => { if (e.target.value && e.target.validity.valid) onSetGoal(e.target.valueAsNumber) }} /></label>
      </div>
      <h2>{thisWeek} of {profile.weeklyGoal} published</h2>
      <PublishingProgress count={thisWeek} goal={profile.weeklyGoal} label="Published this week" />
      <p>{streak ? streak + (streak === 1 ? ' week' : ' weeks') + ' in a row' : hasPosts ? 'Meet your weekly goal to start a streak.' : 'Mark your first post as Posted to see your progress.'}</p>
    </section>
    <MonthlyRhythm comparison={monthlyRhythm(ideas, profile)} />
    <section className="loam-tile rhythm-card">
      <h2>Weekly activity</h2>
      <ol>{days.map(({ date, posts }, i) => <li key={date} aria-current={date === today ? 'date' : undefined}>
        {'Mon Tue Wed Thu Fri Sat Sun'.split(' ')[i]}<strong>{date > today ? '–' : posts}</strong>
      </li>)}</ol>
    </section>
    <section className="loam-tile rhythm-card">
      <h2>Upcoming posts</h2>
      {upcoming.length ? upcoming.map(post => <p className="loam-screen-header" key={post.id}>
        <strong>{post.title}</strong><span>{shortDate(post.scheduledFor!)} {post.scheduledTime}</span>
      </p>) : <p className="loam-muted">Plan your next post in Calendar.</p>}
    </section>
    <section className="loam-tile rhythm-card">
      <h2>Past weeks</h2>
      {history.length ? history.map(week => <p className="loam-screen-header" key={week.start}>
        <span>Week of {shortDate(week.start)}</span>
        <strong>{week.posts}{week.goal ? ' / ' + week.goal + (week.met ? ' · Goal met' : '') : ' · Goal unknown'}</strong>
      </p>) : <p className="loam-muted">Your first weekly result will appear here on Monday.</p>}
      <small className="loam-muted">Weeks run Monday through Sunday in your local time. Goal changes apply to this week and future weeks.</small>
    </section>
  </>
}
