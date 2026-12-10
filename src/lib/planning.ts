import type { EventUrgency, Idea } from '../types'

export function localDate(date = new Date()) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
}

export function weekStart(date = new Date()) {
  const start = new Date(date)
  start.setDate(start.getDate() - (start.getDay() + 6) % 7)
  return start
}

export function publishingRhythm(ideas: Idea[], goal: number, frozenWeeks: string[] = []) {
  const weeks = new Map<string, number>()
  for (const idea of ideas) {
    if (idea.status !== 'posted') continue
    const date = idea.postedAt || idea.scheduledFor || idea.createdAt
    if (date > localDate()) continue
    const week = localDate(weekStart(new Date(date + 'T12:00:00')))
    weeks.set(week, (weeks.get(week) ?? 0) + 1)
  }
  const cursor = weekStart()
  const thisWeek = weeks.get(localDate(cursor)) ?? 0
  if (thisWeek < goal) cursor.setDate(cursor.getDate() - 7)
  let streak = 0
  while ((weeks.get(localDate(cursor)) ?? 0) >= goal || frozenWeeks.includes(localDate(cursor))) {
    if ((weeks.get(localDate(cursor)) ?? 0) >= goal) streak++
    cursor.setDate(cursor.getDate() - 7)
  }
  return { thisWeek, streak }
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
      return { label: 'Posted', badgeClass: 'badge-green', edgeClass: 'edge-green', dotClass: 'event-dot-green' }
    default:
      return { label: 'Planned', badgeClass: 'bg-light-surface-container-high dark:bg-dark-surface-container-high', edgeClass: 'border-l-4 border-l-light-outline', dotClass: 'bg-light-outline' }
  }
}
