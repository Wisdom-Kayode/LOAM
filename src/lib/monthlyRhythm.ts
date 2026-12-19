import type { Idea, Profile } from '../types'
import { localDate, weekStart } from './planning'

const stages = ['seed', 'sprouting', 'scripted', 'posted']
const content = (idea: Idea) => [idea.title, idea.note, idea.hook, idea.script, idea.angle, idea.transcript, ...Object.values(idea.attachments ?? {}).flatMap(a => a.kind === 'note' && a.text.trim() ? [a.text] : [])]
const words = (text = '') => text.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []

function contentSignature(idea: Idea) {
  // A compact fingerprint of normalized creative content, excluding metadata.
  let hash = 2166136261
  for (const character of content(idea).map(text => words(text).join(' ')).join('|')) {
    hash = Math.imul(hash ^ character.codePointAt(0)!, 16777619)
  }
  return (hash >>> 0).toString(36)
}

function substantiveChange(before: Idea, after: Idea) {
  const oldWords = new Set(content(before).flatMap(words))
  return new Set(content(after).flatMap(words).filter(word => !oldWords.has(word))).size >= 3
}

export function recordIdeaWork(idea: Idea, before?: Idea, day = localDate()): Idea {
  const data = before?.rhythmWork
  const signatures = new Set(data?.signatures ?? (before ? [contentSignature(before)] : []))
  const signature = contentSignature(idea)
  const selectedStage = Math.min(2, stages.indexOf(idea.status))
  const stage = selectedStage === 2 && words(idea.script).length >= 3 ? 2
    : selectedStage >= 1 && words(idea.note ?? '').length >= 3 ? 1 : 0
  const priorStage = data?.stage ?? (before ? Math.min(2, stages.indexOf(before.status)) : 0)
  const newRecording = Boolean(idea.audioRecording?.dataUrl &&
    !before?.audioRecording &&
    idea.audioRecording.duration >= 3) || Object.entries(idea.attachments ?? {}).some(([id,a]) =>
      !before?.attachments?.[id] && a.kind === 'voice' && a.recording.duration >= 3 && !!a.recording.dataUrl)
  const hasContent = content(idea).some(text => words(text).length > 0) || newRecording
  const meaningful = before
    ? (substantiveChange(before, idea) && !signatures.has(signature)) || stage > priorStage || newRecording
    : hasContent
  if (!meaningful) return { ...idea, rhythmWork: data }
  signatures.add(signature)
  return { ...idea, rhythmWork: {
    days: [...new Set([...(data?.days ?? []), day])].sort(),
    signatures: [...signatures].sort(),
    stage: Math.max(stage, priorStage),
  } }
}

export function monthlyRhythm(ideas: Idea[], profile: Profile, now = new Date()) {
  const today = localDate(now)
  const currentWeek = localDate(weekStart(now))
  const monthStart = (offset: number) => new Date(now.getFullYear(), now.getMonth() + offset, 1, 12)
  const goals = { ...profile.goalHistory, [currentWeek]: profile.weeklyGoal }
  const changes = Object.keys(goals).filter(day => Number.isInteger(goals[day]) && goals[day] > 0).sort().reverse()
  const activity = new Set<string>()
  const posts = new Map<string, string[]>()
  for (const idea of ideas) {
    if (idea.isDeleted) continue
    for (const day of idea.rhythmWork?.days ?? []) activity.add(day)
    const day = idea.postedAt
    if (idea.status !== 'posted' || !day || day > today) continue
    const date = new Date(day + 'T12:00:00')
    if (Number.isNaN(+date) || localDate(date) !== day) continue
    const week = localDate(weekStart(date))
    posts.set(week, [...(posts.get(week) ?? []), day])
  }

  function series(offset: number) {
    const start = monthStart(offset)
    const length = new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate()
    const weeks = new Map<string, string[]>()
    for (let index = 1; index <= length; index++) {
      const date = new Date(start.getFullYear(), start.getMonth(), index, 12)
      const week = localDate(weekStart(date))
      weeks.set(week, [...(weeks.get(week) ?? []), localDate(date)])
    }
    const elapsed = offset === 0 ? now.getDate() : length
    const values = [0]
    for (let index = 1; index <= elapsed; index++) {
      const day = localDate(new Date(start.getFullYear(), start.getMonth(), index, 12))
      let score = 0
      for (const [week, dates] of weeks) {
        const goal = profile.monthlyGoalLocks?.[week] ?? goals[changes.find(date => date <= week) ?? '']
        const daysWorked = dates.filter(date => date <= day && activity.has(date)).length
        const workTarget = Math.ceil(dates.length * 3 / 7)
        const weight = dates.length / length
        const published = (posts.get(week) ?? []).filter(date => date <= day)
        if (goal > 0 && published.length >= goal && published.some(date => dates.includes(date))) score += 75 * weight
        score += 25 * weight * Math.min(1, daysWorked / workTarget)
      }
      values.push(Math.floor(score + 1e-9))
    }
    const hasHistory = [...weeks].some(([week, dates]) =>
      changes.some(date => date <= week && date < localDate(monthStart(offset + 1)) && (offset === 0 || date !== currentWeek)) || dates.some(day => activity.has(day)) ||
      posts.get(week)?.some(day => dates.includes(day)))
    return { values, length, score: values[values.length - 1], hasHistory,
      name: start.toLocaleDateString(undefined, { month: 'short' }) }
  }
  return { current: series(0), previous: series(-1) }
}
