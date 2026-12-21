import type { EventUrgency, Idea, Profile } from '../types'

export function localDate(date = new Date()) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
}

export function weekStart(date = new Date()) {
  const start = new Date(date)
  start.setDate(start.getDate() - (start.getDay() + 6) % 7)
  return start
}

export function publishingRhythm(ideas: Idea[], profile: Pick<Profile, 'weeklyGoal' | 'goalHistory'>, now = new Date()) {
  const today = localDate(now)
  const monday = weekStart(now)
  const current = localDate(monday)
  const goals = { ...profile.goalHistory, [current]: profile.weeklyGoal }
  const changes = Object.keys(goals).filter(key => key <= current && Number.isInteger(goals[key]) && goals[key] > 0).sort().reverse()
  const counts = new Map<string, number>()
  const daily = new Map<string, number>()
  for (const idea of ideas) {
    const day = idea.postedAt
    if (idea.isDeleted || idea.status !== 'posted' || !day || day > today) continue
    const date = new Date(day + 'T12:00:00')
    if (localDate(date) !== day) continue
    const week = localDate(weekStart(date))
    counts.set(week, (counts.get(week) ?? 0) + 1)
    daily.set(day, (daily.get(day) ?? 0) + 1)
  }
  const offset = (days: number) => {
    const d = new Date(monday)
    d.setDate(d.getDate() + days)
    return localDate(d)
  }
  const weekAt = (index: number) => {
    const start = offset(-7 * index)
    const change = changes.find(date => date <= start)
    const goal = change ? goals[change] : undefined
    const posts = counts.get(start) ?? 0
    return { start, goal, posts, met: goal !== undefined && posts >= goal }
  }
  const thisWeek = counts.get(current) ?? 0
  let streak = 0
  const first = weekAt(0).met ? 0 : 1
  while (weekAt(first + streak).met) streak++
  const earliest = [...counts.keys(), ...changes].sort()[0]
  const history = []
  for (let i = 1; i <= 12 && offset(-7 * i) >= earliest; i++) history.push(weekAt(i))
  const days = Array.from({ length: 7 }, (_, i) => ({ date: offset(i), posts: daily.get(offset(i)) ?? 0 }))
  const upcoming = ideas.filter(i => !i.isDeleted && i.status !== 'posted' && i.scheduledFor && i.scheduledFor >= today)
    .sort((a,b) => (a.scheduledFor! + (a.scheduledTime ?? '')).localeCompare(b.scheduledFor! + (b.scheduledTime ?? '')))
  return { thisWeek, streak, history, days, upcoming, today, hasPosts: counts.size > 0 }
}

export function getEventUrgency(idea: Idea, todayStr = localDate()): EventUrgency {
  if (idea.status === 'posted') return 'completed'
  if (!idea.scheduledFor) return 'future'

  if (idea.scheduledFor === todayStr) {
    return 'due' // Orange
  }

  const schedDate = new Date(`${idea.scheduledFor}T23:59:59`)
  const todayDate = new Date(`${todayStr}T00:00:00`)
  const diffHours = (schedDate.getTime() - todayDate.getTime()) / (1000 * 60 * 60)

  if (schedDate.getTime() < todayDate.getTime()) {
    return 'missed' // Red
  }

  if (diffHours > 0 && diffHours <= 48 + 24) {
    return 'approaching' // Yellow (within 48h)
  }

  return 'future'
}

export function getUrgencyBadge(urgency: EventUrgency) {
  switch (urgency) {
    case 'due':
      return { label: 'Due today', badgeClass: 'badge-orange', edgeClass: 'edge-orange', dotClass: 'event-dot-orange' }
    case 'approaching':
      return { label: 'Due soon', badgeClass: 'badge-yellow', edgeClass: 'edge-yellow', dotClass: 'event-dot-yellow' }
    case 'missed':
      return { label: 'Overdue', badgeClass: 'badge-red', edgeClass: 'edge-red', dotClass: 'event-dot-red' }
    case 'completed':
      return { label: 'Published', badgeClass: 'badge-green', edgeClass: 'edge-green', dotClass: 'event-dot-green' }
    default:
      return { label: 'Planned', badgeClass: 'bg-light-surface-container-high dark:bg-dark-surface-container-high', edgeClass: 'border-l-4 border-l-light-outline', dotClass: 'bg-light-outline' }
  }
}
