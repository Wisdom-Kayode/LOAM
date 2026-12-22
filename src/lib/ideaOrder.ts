import type { Idea } from '../types'

export function lastWorked(idea: Idea) {
  return Date.parse(idea.updatedAt ?? '') || Date.parse(idea.createdAt) || 0
}

export function recentFirst(a: Idea, b: Idea) {
  return lastWorked(b) - lastWorked(a) || b.id.localeCompare(a.id)
}
