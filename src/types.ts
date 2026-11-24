export type Status = 'seed' | 'sprouting' | 'scripted' | 'posted'

export type AccentChoice = 'sage' | 'terracotta' | 'slate' | 'ochre'

export interface Idea {
  id: string
  title: string
  note: string
  status: Status
  tags: string[]
  createdAt: string
  scheduledFor?: string
  hook?: string
  script?: string
  duration?: string
  isResurfaced?: boolean
  daysAgo?: number
  tagCategory?: string
}

export interface Profile {
  name: string
  handle: string
  weeklyGoal: number
  dark: boolean
  accent: AccentChoice
  streakDays: number
  freezeCredits: number
  totalFreezes: number
  morningNudge: boolean
  resurfaceSeeds: boolean
}

export interface ChatMessage {
  id: string
  sender: 'user' | 'claude'
  text: string
  timestamp: string
  hook?: string
  shotList?: string[]
  isDraft?: boolean
}
