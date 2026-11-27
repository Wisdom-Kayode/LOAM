export type Status = 'seed' | 'sprouting' | 'scripted' | 'posted'

export type AccentChoice = 'sage' | 'terracotta' | 'slate' | 'ochre'

export type EventUrgency = 'completed' | 'due' | 'approaching' | 'missed' | 'future'

export interface AudioRecording {
  dataUrl: string
  duration: number
  recordedAt: string
}

export interface Idea {
  id: string
  title: string
  note: string
  status: Status
  tags: string[]
  createdAt: string
  scheduledFor?: string
  scheduledTime?: string
  hook?: string
  script?: string
  duration?: string
  isResurfaced?: boolean
  daysAgo?: number
  tagCategory?: string
  audioRecording?: AudioRecording
  isPinned?: boolean
  isDeleted?: boolean
  deletedAt?: string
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
  customAiName?: string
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

export interface ChatSession {
  id: string
  title: string
  createdAt: string
  updatedAt: string
  ideaId?: string
  ideaTitle?: string
  messages: ChatMessage[]
}

export interface UserSession {
  isAuthenticated: boolean
  isGuest: boolean
  user?: {
    name: string
    email: string
    avatar?: string
  }
}

