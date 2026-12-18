export type Status = 'seed' | 'sprouting' | 'scripted' | 'posted'

export type AccentChoice = 'sage' | 'terracotta' | 'slate' | 'ochre'

export type EventUrgency = 'completed' | 'due' | 'approaching' | 'missed' | 'future'

export interface AudioRecording {
  dataUrl: string
  duration: number
  recordedAt: string
}

export interface Idea {
  rhythmWork?: { days: string[]; signatures: string[]; stage: number }
  nextStep?: string
  angle?: string
  transcript?: string
  filmingChecklist?: string[]
  reminderAt?: string
  updatedAt?: string
  id: string
  title: string
  note: string
  status: Status
  tags: string[]
  createdAt: string
  postedAt?: string
  scheduledFor?: string
  scheduledTime?: string
  hook?: string
  script?: string
  duration?: string
  isResurfaced?: boolean
  tagCategory?: string
  audioRecording?: AudioRecording
  isPinned?: boolean
  isDeleted?: boolean
  deletedAt?: string
}

export interface Profile {
  assistantAnimations?: boolean
  studioName?: string
  themeMode?: 'light' | 'dark' | 'system'
  showStreak?: boolean
  name: string
  handle: string
  weeklyGoal: number
  monthlyGoalLocks?: Record<string, number>
  goalHistory?: Record<string, number>
  topics?: string
  dark: boolean
  accent: AccentChoice
  freezeCredits: number
  frozenWeeks?: string[]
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


export type ScheduledPost =
  | { ideaId: string; time: string; reminderAt?: string }
  | { title: string; note: string; time: string; reminderAt?: string }
