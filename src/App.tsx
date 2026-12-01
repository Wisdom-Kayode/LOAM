import { useEffect, useMemo, useRef, useState } from 'react'
import { defaultChatSessions, ideasDefault, profileDefault } from './data'
import { LandingPage } from './LandingPage'
import { SplashScreen } from './SplashScreen'
import type {
  AccentChoice,
  AudioRecording,
  ChatMessage,
  ChatSession,
  EventUrgency,
  Idea,
  Profile,
  Status,
  UserSession,
} from './types'

const STORAGE_PREFIX = 'loam-v1'
const LEGACY_PREFIX = 'seedspace-v2.1'

// Reference "today" date for consistency across views
const REFERENCE_DATE = '2026-11-24'

function loadFromStorage<T>(key: string, fallback: T): T {
  try {
    const raw =
      localStorage.getItem(`${STORAGE_PREFIX}:${key}`) ??
      localStorage.getItem(`${LEGACY_PREFIX}:${key}`)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

// Calculate color-coded event urgency
function getEventUrgency(idea: Idea, todayStr = REFERENCE_DATE): EventUrgency {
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

function getUrgencyBadge(urgency: EventUrgency) {
  switch (urgency) {
    case 'due':
      return { label: 'DUE TODAY', badgeClass: 'badge-orange', edgeClass: 'edge-orange', dotClass: 'event-dot-orange' }
    case 'approaching':
      return { label: 'APPROACHING (48H)', badgeClass: 'badge-yellow', edgeClass: 'edge-yellow', dotClass: 'event-dot-yellow' }
    case 'missed':
      return { label: 'MISSED / OVERDUE', badgeClass: 'badge-red', edgeClass: 'edge-red', dotClass: 'event-dot-red' }
    case 'completed':
      return { label: 'POSTED', badgeClass: 'badge-green', edgeClass: 'edge-green', dotClass: 'event-dot-green' }
    default:
      return { label: 'PLANNED', badgeClass: 'bg-light-surface-container-high dark:bg-dark-surface-container-high', edgeClass: 'border-l-4 border-l-light-outline', dotClass: 'bg-light-outline' }
  }
}

export default function App() {
  const [profile, setProfile] = useState<Profile>(() => loadFromStorage('profile', profileDefault))
  const [ideas, setIdeas] = useState<Idea[]>(() => {
    const stored = loadFromStorage<Idea[]>('ideas', ideasDefault)
    // Purge trashed ideas older than 14 days (2 weeks)
    const now = new Date().getTime()
    const TWO_WEEKS_MS = 14 * 24 * 60 * 60 * 1000
    return stored.filter((i) => {
      if (i.isDeleted && i.deletedAt) {
        const deletedTime = new Date(i.deletedAt).getTime()
        if (now - deletedTime > TWO_WEEKS_MS) return false
      }
      return true
    })
  })

  const [chatSessions, setChatSessions] = useState<ChatSession[]>(() =>
    loadFromStorage('chat_sessions', defaultChatSessions)
  )

  const [session, setSession] = useState<UserSession | null>(() =>
    loadFromStorage<UserSession | null>('user_session', null)
  )
  const [showSplash, setShowSplash] = useState(true)

  useEffect(() => {
    const bootSplash = document.getElementById('boot-splash')
    if (bootSplash) {
      bootSplash.remove()
    }
  }, [])

  const [activeTab, setActiveTab] = useState<'today' | 'ideas' | 'calendar' | 'streak' | 'claude'>('today')
  const [showSettings, setShowSettings] = useState(false)
  const [showTrash, setShowTrash] = useState(false)
  const [selectedIdea, setSelectedIdea] = useState<Idea | null>(null)
  const [isNewIdea, setIsNewIdea] = useState(false)
  const [toastMessage, setToastMessage] = useState<string | null>(null)

  // Active ideas (excluding trash)
  const activeIdeas = useMemo(() => {
    return ideas
      .filter((i) => !i.isDeleted)
      .sort((a, b) => {
        // Pinned ideas first
        if (a.isPinned && !b.isPinned) return -1
        if (!a.isPinned && b.isPinned) return 1
        return 0
      })
  }, [ideas])

  const trashedIdeas = useMemo(() => {
    return ideas.filter((i) => i.isDeleted)
  }, [ideas])

  // Sync theme and accent to document
  useEffect(() => {
    localStorage.setItem(`${STORAGE_PREFIX}:profile`, JSON.stringify(profile))
    if (profile.dark) {
      document.documentElement.classList.add('dark')
    } else {
      document.documentElement.classList.remove('dark')
    }
    document.documentElement.dataset.theme = profile.dark ? 'dark' : 'light'
    document.documentElement.dataset.accent = profile.accent
  }, [profile])

  useEffect(() => {
    localStorage.setItem(`${STORAGE_PREFIX}:ideas`, JSON.stringify(ideas))
  }, [ideas])

  useEffect(() => {
    localStorage.setItem(`${STORAGE_PREFIX}:chat_sessions`, JSON.stringify(chatSessions))
  }, [chatSessions])

  const showToast = (msg: string) => {
    setToastMessage(msg)
    setTimeout(() => setToastMessage(null), 3500)
  }

  const saveIdea = (updated: Idea) => {
    setIdeas((prev) => {
      const exists = prev.some((i) => i.id === updated.id)
      if (exists) {
        return prev.map((i) => (i.id === updated.id ? updated : i))
      }
      return [updated, ...prev]
    })
    setSelectedIdea(null)
    setIsNewIdea(false)
    showToast('Idea saved successfully')
  }

  const trashIdea = (id: string) => {
    setIdeas((prev) =>
      prev.map((i) => (i.id === id ? { ...i, isDeleted: true, deletedAt: new Date().toISOString() } : i))
    )
    showToast('Moved to Trash (auto-purges in 14 days)')
  }

  const restoreIdea = (id: string) => {
    setIdeas((prev) =>
      prev.map((i) => (i.id === id ? { ...i, isDeleted: false, deletedAt: undefined } : i))
    )
    showToast('Idea restored')
  }

  const permanentlyDeleteIdea = (id: string) => {
    setIdeas((prev) => prev.filter((i) => i.id !== id))
    showToast('Permanently deleted')
  }

  const togglePinIdea = (id: string) => {
    setIdeas((prev) =>
      prev.map((i) => (i.id === id ? { ...i, isPinned: !i.isPinned } : i))
    )
    const target = ideas.find((i) => i.id === id)
    showToast(target?.isPinned ? 'Idea unpinned' : 'Prioritized to top')
  }

  const openNewIdeaModal = (initial?: Partial<Idea>) => {
    setSelectedIdea({
      id: crypto.randomUUID(),
      title: initial?.title || '',
      note: initial?.note || '',
      status: initial?.status || 'seed',
      tags: initial?.tags || [],
      createdAt: new Date().toISOString().slice(0, 10),
      duration: '0:30',
      ...initial,
    })
    setIsNewIdea(true)
  }

  const handleEnterApp = (isGuest: boolean, user?: { name: string; email: string }) => {
    const newSession: UserSession = {
      isAuthenticated: !isGuest,
      isGuest,
      user: user || { name: profile.name, email: 'creator@loam.studio' },
    }
    setSession(newSession)
    localStorage.setItem(`${STORAGE_PREFIX}:user_session`, JSON.stringify(newSession))
    if (user?.name) {
      setProfile((prev) => ({ ...prev, name: user.name }))
    }
    showToast(isGuest ? 'Entered LOAM as Guest Creator' : `Welcome back, ${user?.name || profile.name}!`)
  }

  const handleExitToLanding = () => {
    setSession(null)
    localStorage.removeItem(`${STORAGE_PREFIX}:user_session`)
    setShowSettings(false)
    setShowTrash(false)
  }

  const aiName = profile.customAiName || 'Studio AI'

  if (showSplash) {
    return <SplashScreen onComplete={() => setShowSplash(false)} />
  }

  if (!session) {
    return (
      <LandingPage
        profile={profile}
        onToggleTheme={() => {
          setProfile((prev) => ({ ...prev, dark: !prev.dark }))
        }}
        onEnterApp={handleEnterApp}
        onReplaySplash={() => setShowSplash(true)}
      />
    )
  }

  return (
    <div className="min-h-screen w-full paper-grain flex flex-col justify-between pb-28 max-w-md mx-auto relative shadow-sm bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-50 bg-[#5C2E0E] dark:bg-[#DFB693] text-white dark:text-[#261104] px-4 py-2 rounded-full font-label text-label-sm shadow-lg flex items-center gap-2">
          <span className="material-symbols-outlined text-title-md">info</span>
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Shared Top Bar (Nourify Compact Header + Bulb on Soil Logo) */}
      <header className="sticky top-0 z-30 bg-light-surface/90 dark:bg-dark-surface/90 backdrop-blur-md px-page-margin py-gutter-md flex items-center justify-between">
        <button
          type="button"
          className="flex items-center gap-2.5 text-left tap-feedback"
          onClick={() => {
            setActiveTab('today')
            setShowSettings(false)
            setShowTrash(false)
          }}
        >
          <div className="w-9 h-9 rounded-full overflow-hidden shadow-xs ring-2 ring-[#5C2E0E]/15 shrink-0">
            <img src="/logos/loam-icon.jpg" alt="LOAM" className="w-full h-full object-cover scale-[1.12]" />
          </div>
          <span className="font-headline font-extrabold text-lg tracking-tight text-[#5C2E0E] dark:text-[#DFB693]">
            LOAM
          </span>
        </button>

        <div className="flex items-center gap-2">
          {/* Visitor / Landing view button */}
          <button
            type="button"
            title="Switch to Visitor / Landing Page view"
            aria-label="Visitor landing page"
            className="tap-feedback inline-flex items-center gap-1 h-9 px-3 rounded-full border border-black/[0.06] dark:border-white/10 bg-white dark:bg-[#1E1B18] text-[#5C2E0E] dark:text-[#DFB693] text-xs font-semibold shadow-2xs hover:bg-[#F3F4F6] dark:hover:bg-[#2F2A25] transition-colors"
            onClick={handleExitToLanding}
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              public
            </span>
            <span>Overview</span>
          </button>

          {/* Trash shortcut */}
          <button
            type="button"
            aria-label="View trash"
            className={`tap-feedback inline-flex items-center justify-center w-9 h-9 rounded-full border border-black/[0.06] dark:border-white/10 transition-colors relative shadow-2xs ${showTrash
              ? 'bg-[#5C2E0E] text-white'
              : 'bg-white dark:bg-[#1E1B18] text-light-on-surface dark:text-dark-on-surface'
              }`}
            onClick={() => {
              setShowTrash(!showTrash)
              setShowSettings(false)
            }}
          >
            <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
              delete
            </span>
            {trashedIdeas.length > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 bg-[#DC2626] text-white text-[10px] font-mono rounded-full flex items-center justify-center">
                {trashedIdeas.length}
              </span>
            )}
          </button>

          {/* Settings / Profile avatar pill */}
          <button
            type="button"
            aria-label="Open studio settings"
            className={`tap-feedback inline-flex items-center justify-center w-9 h-9 rounded-full font-bold text-xs transition-transform duration-state-change ease-state-change shadow-2xs ${showSettings
              ? 'bg-[#5C2E0E] text-white ring-2 ring-[#5C2E0E]/30'
              : 'bg-[#EFE3D6] dark:bg-[#382B22] text-[#5C2E0E] dark:text-[#DFB693] border border-[#EAD8C4] dark:border-[#4A3525]'
              }`}
            onClick={() => {
              setShowSettings(!showSettings)
              setShowTrash(false)
            }}
          >
            {profile.name[0]}
          </button>
        </div>
      </header>

      {/* Main Screen Content */}
      <main className="flex-1 px-page-margin pt-gutter-xl flex flex-col gap-gutter-lg">
        {showTrash ? (
          <TrashScreen
            trashedIdeas={trashedIdeas}
            onRestore={restoreIdea}
            onDeleteForever={permanentlyDeleteIdea}
            onClose={() => setShowTrash(false)}
          />
        ) : showSettings ? (
          <SettingsScreen
            profile={profile}
            setProfile={setProfile}
            onClose={() => setShowSettings(false)}
            onExitToLanding={handleExitToLanding}
            onReplaySplash={() => setShowSplash(true)}
          />
        ) : (
          <>
            {activeTab === 'today' && (
              <TodayScreen
                profile={profile}
                ideas={activeIdeas}
                onSelectIdea={setSelectedIdea}
                onOpenClaude={() => setActiveTab('claude')}
                onOpenRhythm={() => setActiveTab('streak')}
                onToggleIdeaStatus={(id, nextStatus) => {
                  setIdeas((all) => all.map((i) => (i.id === id ? { ...i, status: nextStatus } : i)))
                }}
              />
            )}

            {activeTab === 'ideas' && (
              <IdeasScreen
                ideas={activeIdeas}
                onSelectIdea={setSelectedIdea}
                onNewSeed={() => openNewIdeaModal()}
                onSwipeDelete={trashIdea}
                onSwipePrioritize={togglePinIdea}
                onOpenTrash={() => setShowTrash(true)}
              />
            )}

            {activeTab === 'calendar' && (
              <CalendarScreen
                ideas={activeIdeas}
                onSelectIdea={setSelectedIdea}
                onScheduleIdea={(date, ideaOrNew) => {
                  if (typeof ideaOrNew === 'string') {
                    // Pick existing idea by id
                    setIdeas((all) =>
                      all.map((i) => (i.id === ideaOrNew ? { ...i, scheduledFor: date } : i))
                    )
                  } else {
                    // Create new planned idea
                    const newIdea: Idea = {
                      id: crypto.randomUUID(),
                      title: ideaOrNew.title || 'Scheduled Post',
                      note: ideaOrNew.note || '',
                      status: 'scripted',
                      tags: ['calendar'],
                      createdAt: new Date().toISOString().slice(0, 10),
                      scheduledFor: date,
                      scheduledTime: ideaOrNew.time || '13:00',
                      duration: '0:30',
                    }
                    setIdeas((all) => [newIdea, ...all])
                  }
                  showToast(`Scheduled for ${date}`)
                }}
                onSwipeComplete={(id) => {
                  setIdeas((all) => all.map((i) => (i.id === id ? { ...i, status: 'posted' } : i)))
                  showToast('Marked as Completed')
                }}
                onSwipeDelete={trashIdea}
              />
            )}

            {activeTab === 'streak' && (
              <StreakScreen
                profile={profile}
                ideas={activeIdeas}
                onToggleFreeze={() => {
                  setProfile((p) => ({
                    ...p,
                    freezeCredits: p.freezeCredits > 0 ? p.freezeCredits - 1 : p.totalFreezes,
                  }))
                }}
              />
            )}

            {activeTab === 'claude' && (
              <ClaudeScreen
                aiName={aiName}
                sessions={chatSessions}
                ideas={activeIdeas}
                onSaveSessions={setChatSessions}
                onMoveToScripted={(hook, note) => {
                  openNewIdeaModal({
                    title: 'Script from AI Studio',
                    hook,
                    note,
                    status: 'scripted',
                    duration: '0:30',
                  })
                }}
              />
            )}
          </>
        )}
      </main>

      {/* Shared Bottom Navigation (Nourify Clean Pill Dock + Soil Brown Active) */}
      <nav
        aria-label="Primary studio navigation"
        className="fixed bottom-3 inset-x-3 z-30 bg-white/95 dark:bg-[#191715]/95 backdrop-blur-md border border-black/[0.06] dark:border-white/10 rounded-[26px] px-2 py-2 max-w-[424px] mx-auto shadow-lg"
      >
        <div className="grid grid-cols-5 items-center gap-1">
          <button
            type="button"
            className={`flex flex-col items-center justify-center gap-0.5 py-2 rounded-[18px] transition-all ${activeTab === 'today' && !showSettings && !showTrash
              ? 'bg-[#5C2E0E] dark:bg-[#DFB693] text-white dark:text-[#261104] font-semibold shadow-sm'
              : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-[#F3F4F6] dark:hover:bg-[#25211D]'
              }`}
            onClick={() => {
              setActiveTab('today')
              setShowSettings(false)
              setShowTrash(false)
            }}
          >
            <span
              className="material-symbols-outlined text-[20px]"
              style={activeTab === 'today' && !showSettings && !showTrash ? { fontVariationSettings: "'FILL' 1" } : undefined}
              aria-hidden="true"
            >
              today
            </span>
            <span className="font-label text-[10px]">Today</span>
          </button>

          <button
            type="button"
            className={`flex flex-col items-center justify-center gap-0.5 py-2 rounded-[18px] transition-all ${activeTab === 'ideas' && !showSettings && !showTrash
              ? 'bg-[#5C2E0E] dark:bg-[#DFB693] text-white dark:text-[#261104] font-semibold shadow-sm'
              : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-[#F3F4F6] dark:hover:bg-[#25211D]'
              }`}
            onClick={() => {
              setActiveTab('ideas')
              setShowSettings(false)
              setShowTrash(false)
            }}
          >
            <span
              className="material-symbols-outlined text-[20px]"
              style={activeTab === 'ideas' && !showSettings && !showTrash ? { fontVariationSettings: "'FILL' 1" } : undefined}
              aria-hidden="true"
            >
              lightbulb
            </span>
            <span className="font-label text-[10px]">Ideas</span>
          </button>

          <button
            type="button"
            className={`flex flex-col items-center justify-center gap-0.5 py-2 rounded-[18px] transition-all ${activeTab === 'calendar' && !showSettings && !showTrash
              ? 'bg-[#5C2E0E] dark:bg-[#DFB693] text-white dark:text-[#261104] font-semibold shadow-sm'
              : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-[#F3F4F6] dark:hover:bg-[#25211D]'
              }`}
            onClick={() => {
              setActiveTab('calendar')
              setShowSettings(false)
              setShowTrash(false)
            }}
          >
            <span
              className="material-symbols-outlined text-[20px]"
              style={activeTab === 'calendar' && !showSettings && !showTrash ? { fontVariationSettings: "'FILL' 1" } : undefined}
              aria-hidden="true"
            >
              calendar_month
            </span>
            <span className="font-label text-[10px]">Calendar</span>
          </button>

          <button
            type="button"
            className={`flex flex-col items-center justify-center gap-0.5 py-2 rounded-[18px] transition-all ${activeTab === 'streak' && !showSettings && !showTrash
              ? 'bg-[#5C2E0E] dark:bg-[#DFB693] text-white dark:text-[#261104] font-semibold shadow-sm'
              : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-[#F3F4F6] dark:hover:bg-[#25211D]'
              }`}
            onClick={() => {
              setActiveTab('streak')
              setShowSettings(false)
              setShowTrash(false)
            }}
          >
            <span
              className="material-symbols-outlined text-[20px]"
              style={activeTab === 'streak' && !showSettings && !showTrash ? { fontVariationSettings: "'FILL' 1" } : undefined}
              aria-hidden="true"
            >
              eco
            </span>
            <span className="font-label text-[10px]">Streak</span>
          </button>

          <button
            type="button"
            className={`flex flex-col items-center justify-center gap-0.5 py-2 rounded-[18px] transition-all ${activeTab === 'claude' && !showSettings && !showTrash
              ? 'bg-[#5C2E0E] dark:bg-[#DFB693] text-white dark:text-[#261104] font-semibold shadow-sm'
              : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-[#F3F4F6] dark:hover:bg-[#25211D]'
              }`}
            onClick={() => {
              setActiveTab('claude')
              setShowSettings(false)
              setShowTrash(false)
            }}
          >
            <span
              className="material-symbols-outlined text-[20px]"
              style={activeTab === 'claude' && !showSettings && !showTrash ? { fontVariationSettings: "'FILL' 1" } : undefined}
              aria-hidden="true"
            >
              auto_awesome
            </span>
            <span className="font-label text-[10px]">{aiName.split(' ')[0]}</span>
          </button>
        </div>
      </nav>

      {/* Idea Panel / Composer Drawer */}
      {(selectedIdea || isNewIdea) && (
        <IdeaDrawer
          idea={
            selectedIdea || {
              id: crypto.randomUUID(),
              title: '',
              note: '',
              status: 'seed',
              tags: [],
              createdAt: new Date().toISOString().slice(0, 10),
            }
          }
          isNew={isNewIdea}
          onClose={() => {
            setSelectedIdea(null)
            setIsNewIdea(false)
          }}
          onSave={saveIdea}
          onDelete={trashIdea}
        />
      )}
    </div>
  )
}

/* =========================================================================
   SWIPEABLE CARD COMPONENT
   ========================================================================= */
function SwipeableCard({
  children,
  onSwipeLeft,
  onSwipeRight,
  leftLabel = 'Delete',
  rightLabel = 'Prioritize',
}: {
  children: React.ReactNode
  onSwipeLeft?: () => void
  onSwipeRight?: () => void
  leftLabel?: string
  rightLabel?: string
}) {
  const [offsetX, setOffsetX] = useState(0)
  const startX = useRef(0)
  const isDragging = useRef(false)

  const handleTouchStart = (e: React.TouchEvent | React.MouseEvent) => {
    isDragging.current = true
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX
    startX.current = clientX
  }

  const handleTouchMove = (e: React.TouchEvent | React.MouseEvent) => {
    if (!isDragging.current) return
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX
    const diff = clientX - startX.current
    // Constrain offset
    if (Math.abs(diff) < 140) {
      setOffsetX(diff)
    }
  }

  const handleTouchEnd = () => {
    if (!isDragging.current) return
    isDragging.current = false
    if (offsetX < -65 && onSwipeLeft) {
      onSwipeLeft()
    } else if (offsetX > 65 && onSwipeRight) {
      onSwipeRight()
    }
    setOffsetX(0)
  }

  return (
    <div className="swipe-item-wrapper">
      {/* Right Reveal (Delete) */}
      <div className="swipe-action-reveal-right">
        <span className="material-symbols-outlined text-title-md mr-1">delete</span>
        {leftLabel}
      </div>

      {/* Left Reveal (Prioritize/Pin) */}
      <div className="swipe-action-reveal-left">
        <span className="material-symbols-outlined text-title-md mr-1">push_pin</span>
        {rightLabel}
      </div>

      <div
        className="swipe-content"
        style={{ transform: `translateX(${offsetX}px)` }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onMouseDown={handleTouchStart}
        onMouseMove={handleTouchMove}
        onMouseUp={handleTouchEnd}
        onMouseLeave={handleTouchEnd}
      >
        {children}
      </div>
    </div>
  )
}

/* =========================================================================
   1. TODAY SCREEN (Nourify Dashboard Style + Soil Brown Buttons & Progress)
   ========================================================================= */
function TodayScreen({
  profile,
  ideas,
  onSelectIdea,
  onOpenClaude,
  onOpenRhythm,
  onToggleIdeaStatus,
}: {
  profile: Profile
  ideas: Idea[]
  onSelectIdea: (i: Idea) => void
  onOpenClaude: () => void
  onOpenRhythm: () => void
  onToggleIdeaStatus: (id: string, s: Status) => void
}) {
  const [summaryFilter, setSummaryFilter] = useState<'summary' | 'alerts' | 'focus'>('summary')
  const todayIdea = ideas.find((i) => i.id === '1') || ideas[0]
  const resurfacedSeed = ideas.find((i) => i.isResurfaced) || ideas[1]
  const isPostedToday = todayIdea?.status === 'posted'

  // Metric calculation for Total Count Board
  const totalIdeas = ideas.length
  const totalInProgress = ideas.filter((i) => i.status !== 'posted').length
  const totalPosted = ideas.filter((i) => i.status === 'posted').length
  const rhythmPct = totalIdeas > 0 ? Math.min(100, Math.round(((totalPosted + 4) / (totalIdeas + 2)) * 100)) : 80

  // Filter Yellow (Approaching) and Orange (Due Today) events
  const actionItems = useMemo(() => {
    return ideas
      .map((idea) => ({ idea, urgency: getEventUrgency(idea) }))
      .filter(({ urgency }) => urgency === 'due' || urgency === 'approaching')
  }, [ideas])

  return (
    <>
      {/* Greeting Header (Nourify "Hello, Noele Floren!" style) */}
      <section className="stagger-1 flex items-end justify-between gap-gutter-md">
        <div className="flex flex-col gap-0.5">
          <span className="text-sm font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Hello,
          </span>
          <h1 className="font-headline text-display-lg-mobile text-light-on-surface dark:text-dark-on-surface tracking-tight">
            {profile.name}!
          </h1>
        </div>
        <span className="font-mono text-[11px] font-semibold px-3 py-1 rounded-full bg-[#EFE3D6] dark:bg-[#382B22] text-[#5C2E0E] dark:text-[#DFB693]">
          🔥 {profile.streakDays}d Streak
        </span>
      </section>

      {/* Nourify Horizontal Pill Switcher (Active Soil Brown Pill) */}
      <section className="stagger-1 flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
        <button
          type="button"
          onClick={() => setSummaryFilter('summary')}
          className={`px-4 py-2 rounded-full text-xs font-semibold shrink-0 transition-all ${summaryFilter === 'summary'
            ? 'bg-[#5C2E0E] dark:bg-[#DFB693] text-white dark:text-[#261104] shadow-sm'
            : 'bg-white dark:bg-[#1E1B18] text-light-on-surface-variant dark:text-dark-on-surface-variant border border-black/[0.05] dark:border-white/10'
            }`}
        >
          Daily Summary
        </button>
        <button
          type="button"
          onClick={() => setSummaryFilter('alerts')}
          className={`px-4 py-2 rounded-full text-xs font-semibold shrink-0 transition-all flex items-center gap-1.5 ${summaryFilter === 'alerts'
            ? 'bg-[#5C2E0E] dark:bg-[#DFB693] text-white dark:text-[#261104] shadow-sm'
            : 'bg-white dark:bg-[#1E1B18] text-light-on-surface-variant dark:text-dark-on-surface-variant border border-black/[0.05] dark:border-white/10'
            }`}
        >
          <span>Urgent Alerts</span>
          {actionItems.length > 0 && (
            <span className="w-4 h-4 rounded-full bg-[#EA580C] text-white text-[10px] flex items-center justify-center">
              {actionItems.length}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setSummaryFilter('focus')}
          className={`px-4 py-2 rounded-full text-xs font-semibold shrink-0 transition-all ${summaryFilter === 'focus'
            ? 'bg-[#5C2E0E] dark:bg-[#DFB693] text-white dark:text-[#261104] shadow-sm'
            : 'bg-white dark:bg-[#1E1B18] text-light-on-surface-variant dark:text-dark-on-surface-variant border border-black/[0.05] dark:border-white/10'
            }`}
        >
          Today's Post
        </button>
      </section>

      {/* Nourify Vibrant Hero Status Card -> Harmonized Rich Soil Brown Card */}
      {summaryFilter === 'summary' && (
        <section className="stagger-2 nourify-hero-card p-5">
          <div className="nourify-hero-dots absolute inset-0 pointer-events-none" />
          <div className="relative z-10 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-[#FDF9EC] text-[#5C2E0E] flex items-center justify-center shadow-xs">
                  <span className="material-symbols-outlined text-[19px]">bolt</span>
                </div>
                <span className="font-semibold text-[15px] text-[#FDF9EC]">You are on rhythm!</span>
              </div>
              <button
                type="button"
                onClick={onOpenRhythm}
                className="text-[#FDF9EC]/90 hover:text-white text-xs font-semibold px-3 py-1 rounded-full bg-white/10"
              >
                Details
              </button>
            </div>

            <div className="flex items-end gap-3">
              <span className="text-4xl font-extrabold tracking-tight tabular-nums leading-none text-[#FDF9EC]">
                {rhythmPct}%
              </span>
              <div className="flex flex-col gap-0.5">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/15 text-[10px] font-semibold text-[#FDF9EC] w-fit">
                  ↑ Increased +12%
                </span>
                <span className="text-[11px] text-[#FDF9EC]/80">
                  <strong>Keep it up!</strong> Creative cadence on track
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="w-full h-7 rounded-2xl nourify-hatched-track p-1 flex items-center">
                <div
                  className="h-full rounded-xl bg-[#FDF9EC] shadow-sm transition-all duration-700"
                  style={{ width: `${rhythmPct}%` }}
                />
              </div>
              <div className="flex justify-between text-[10px] text-[#FDF9EC]/75 font-medium">
                <span>Idle</span>
                <span>Consistent Studio</span>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Calm Monochrome Activity Summary Bento Cards (Unified Soil & Sand Tones) */}
      <section className="stagger-2 flex flex-col gap-3">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
            Activity Summary
          </h2>
          <button
            type="button"
            onClick={onOpenRhythm}
            className="text-xs font-semibold text-[#5C2E0E] dark:text-[#D4B292]"
          >
            •••
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <div className="rounded-[22px] bg-white dark:bg-[#1C1A18] border border-black/[0.05] dark:border-white/[0.07] p-3.5 shadow-2xs flex flex-col gap-2.5">
            <div className="w-8 h-8 rounded-full bg-[#F3EDE4] dark:bg-[#2D2620] text-[#5C2E0E] dark:text-[#D4B292] flex items-center justify-center">
              <span className="material-symbols-outlined text-[18px]">lightbulb</span>
            </div>
            <div>
              <span className="block font-headline text-xl font-extrabold text-light-on-surface dark:text-dark-on-surface tabular-nums">
                {totalIdeas}
              </span>
              <span className="text-[11px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Total Ideas
              </span>
            </div>
          </div>

          <div className="rounded-[22px] bg-white dark:bg-[#1C1A18] border border-black/[0.05] dark:border-white/[0.07] p-3.5 shadow-2xs flex flex-col gap-2.5">
            <div className="w-8 h-8 rounded-full bg-[#F3EDE4] dark:bg-[#2D2620] text-[#5C2E0E] dark:text-[#D4B292] flex items-center justify-center">
              <span className="material-symbols-outlined text-[18px]">edit_note</span>
            </div>
            <div>
              <span className="block font-headline text-xl font-extrabold text-light-on-surface dark:text-dark-on-surface tabular-nums">
                {totalInProgress}
              </span>
              <span className="text-[11px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                In Progress
              </span>
            </div>
          </div>

          <div className="rounded-[22px] bg-white dark:bg-[#1C1A18] border border-black/[0.05] dark:border-white/[0.07] p-3.5 shadow-2xs flex flex-col gap-2.5">
            <div className="w-8 h-8 rounded-full bg-[#F3EDE4] dark:bg-[#2D2620] text-[#5C2E0E] dark:text-[#D4B292] flex items-center justify-center">
              <span className="material-symbols-outlined text-[18px]">check_circle</span>
            </div>
            <div>
              <span className="block font-headline text-xl font-extrabold text-light-on-surface dark:text-dark-on-surface tabular-nums">
                {totalPosted}
              </span>
              <span className="text-[11px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Posted
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Yellow & Orange Action Events Section */}
      {actionItems.length > 0 && summaryFilter !== 'focus' && (
        <section className="stagger-2 flex flex-col gap-2.5">
          <div className="flex items-center justify-between px-0.5">
            <span className="font-mono text-[11px] font-bold uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Due & Approaching (48h)
            </span>
            <span className="font-mono text-[11px] font-bold tabular-nums text-[#5C2E0E] dark:text-[#DFB693]">
              {actionItems.length} POSTS
            </span>
          </div>

          {actionItems.map(({ idea, urgency }) => {
            const badge = getUrgencyBadge(urgency)
            return (
              <div
                key={idea.id}
                role="button"
                tabIndex={0}
                className={`card card-elevated ${badge.edgeClass} p-4 flex flex-col gap-1.5 cursor-pointer tap-feedback`}
                onClick={() => onSelectIdea(idea)}
              >
                <div className="flex items-center justify-between">
                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold ${badge.badgeClass}`}>
                    {badge.label}
                  </span>
                  <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {idea.scheduledTime ? `At ${idea.scheduledTime}` : 'All day'}
                  </span>
                </div>
                <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                  {idea.title}
                </h3>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant line-clamp-1">
                  {idea.note}
                </p>
              </div>
            )
          })}
        </section>
      )}

      {/* Today's Focus Card */}
      {todayIdea && summaryFilter !== 'alerts' && (
        <article className="stagger-3 card card-elevated p-5 flex flex-col gap-3.5">
          <header className="flex items-start justify-between gap-gutter-sm">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-full bg-[#EFE3D6] dark:bg-[#382B22] text-[#5C2E0E] dark:text-[#DFB693] flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[19px]">movie_edit</span>
              </div>
              <div className="flex flex-col">
                <span className="font-mono text-[10px] font-bold uppercase text-[#5C2E0E] dark:text-[#DFB693]">
                  TODAY'S SPOTLIGHT
                </span>
                <h2 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  {todayIdea.title}
                </h2>
              </div>
            </div>
            <span className="font-mono text-[10px] font-bold uppercase px-2.5 py-1 rounded-full bg-[#F3F4F6] dark:bg-[#25211D] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0 tabular-nums">
              {isPostedToday ? 'POSTED' : 'SCRIPT · 0:38'}
            </span>
          </header>

          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
            {todayIdea.note}
          </p>

          <div className="pt-2 flex items-center gap-2.5">
            <button
              type="button"
              className="tap-feedback flex-1 inline-flex items-center justify-between pl-5 pr-2 py-2 rounded-full bg-[#5C2E0E] dark:bg-[#DFB693] text-white dark:text-[#261104] shadow-md shadow-[#5C2E0E]/20 transition-all"
              onClick={() => onToggleIdeaStatus(todayIdea.id, isPostedToday ? 'scripted' : 'posted')}
            >
              <span className="font-label text-label-lg">
                {isPostedToday ? 'Posted · Undo' : 'Mark as posted'}
              </span>
              <span className="w-8 h-8 rounded-full bg-[#915022] dark:bg-[#5C2E0E] text-white flex items-center justify-center">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  check
                </span>
              </span>
            </button>
            <button
              type="button"
              className="tap-feedback inline-flex items-center justify-center px-5 py-3 rounded-full bg-[#F3F4F6] dark:bg-[#25211D] text-light-on-surface dark:text-dark-on-surface font-semibold text-xs transition-transform"
              onClick={onOpenClaude}
            >
              Polish AI
            </button>
          </div>
        </article>
      )}

      {/* Resurfaced Seed */}
      {resurfacedSeed && summaryFilter === 'summary' && (
        <article className="stagger-4 card card-elevated p-4 flex flex-col gap-2">
          <header className="flex items-center justify-between gap-gutter-sm">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-full overflow-hidden">
                <img src="/logos/loam-icon.jpg" alt="" className="w-full h-full object-cover scale-[1.12]" />
              </div>
              <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                {resurfacedSeed.title}
              </span>
            </div>
            <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#F5ECE0] dark:bg-[#2F2A25] text-[#5C2E0E] dark:text-[#DFB693] tabular-nums shrink-0">
              {resurfacedSeed.daysAgo || 18}d AGO
            </span>
          </header>
          <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
            {resurfacedSeed.note}
          </p>
          <footer className="pt-2 border-t border-black/[0.05] dark:border-white/[0.06] flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant">
              EVERGREEN SPARK
            </span>
            <button
              type="button"
              className="font-label text-xs font-bold text-[#5C2E0E] dark:text-[#DFB693]"
              onClick={() => onSelectIdea(resurfacedSeed)}
            >
              Cultivate now →
            </button>
          </footer>
        </article>
      )}
    </>
  )
}

/* =========================================================================
   2. IDEAS SCREEN (With Synchronized Sliding Tabs, Swiping & Audio Notes)
   ========================================================================= */
function IdeasScreen({
  ideas,
  onSelectIdea,
  onNewSeed,
  onSwipeDelete,
  onSwipePrioritize,
  onOpenTrash,
}: {
  ideas: Idea[]
  onSelectIdea: (i: Idea) => void
  onNewSeed: () => void
  onSwipeDelete: (id: string) => void
  onSwipePrioritize: (id: string) => void
  onOpenTrash: () => void
}) {
  const [stageIdx, setStageIdx] = useState(0)
  const stages: Status[] = ['seed', 'sprouting', 'scripted', 'posted']
  const stageLabels = ['Seed', 'Sprout', 'Script', 'Post']

  const kanbanRef = useRef<HTMLDivElement>(null)

  const stageCounts = useMemo(() => {
    return stages.map((s) => ideas.filter((i) => i.status === s).length)
  }, [ideas])

  // Synchronize category highlight when user scrolls through columns
  const handleKanbanScroll = () => {
    if (!kanbanRef.current) return
    const scrollLeft = kanbanRef.current.scrollLeft
    const colWidth = 304 // 288px width + 16px gap
    const newIdx = Math.round(scrollLeft / colWidth)
    if (newIdx >= 0 && newIdx < 4 && newIdx !== stageIdx) {
      setStageIdx(newIdx)
    }
  }

  // Smooth scroll to column when clicking category head
  const handleTabClick = (idx: number) => {
    setStageIdx(idx)
    if (kanbanRef.current) {
      kanbanRef.current.scrollTo({ left: idx * 304, behavior: 'smooth' })
    }
  }

  return (
    <>
      {/* Header */}
      <section className="stagger-1 flex items-end justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
            {ideas.length} IDEAS · 4 STAGES
          </span>
          <h1 className="font-headline text-display-lg-mobile text-light-on-surface dark:text-dark-on-surface">Idea Bank</h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="tap-feedback inline-flex items-center justify-center gap-2 pl-4 pr-1.5 py-1.5 rounded-full bg-[#5C2E0E] dark:bg-[#DFB693] text-white dark:text-[#261104] shadow-md shadow-[#5C2E0E]/20 transition-transform duration-state-change ease-state-change"
            onClick={onNewSeed}
          >
            <span className="font-label text-label-md">New seed</span>
            <span className="w-6 h-6 rounded-full bg-[#915022] dark:bg-[#5C2E0E] text-white flex items-center justify-center">
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                add
              </span>
            </span>
          </button>
        </div>
      </section>

      {/* Swipe Instructions Hint */}
      <div className="text-[11px] font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-center justify-between px-1">
        <span>Swipe right to pin · Swipe left to trash</span>
        <button type="button" onClick={onOpenTrash} className="text-[#5C2E0E] dark:text-[#DFB693] font-semibold underline">
          Open Trash
        </button>
      </div>

      {/* Connected Sliding Stage Selector */}
      <div className="stagger-2">
        <div
          role="tablist"
          aria-label="Idea stages"
          className="relative grid grid-cols-4 p-1.5 rounded-full bg-white dark:bg-[#191715] border border-black/[0.06] dark:border-white/10 shadow-2xs"
        >
          <div
            className="absolute top-1.5 bottom-1.5 rounded-full bg-[#5C2E0E] dark:bg-[#DFB693] shadow-sm transition-transform duration-tab-slide ease-tab-slide"
            style={{
              width: 'calc(25% - 6px)',
              left: '3px',
              transform: `translateX(${stageIdx * 100}%)`,
            }}
            aria-hidden="true"
          />
          {stages.map((st, idx) => (
            <button
              key={st}
              role="tab"
              aria-selected={stageIdx === idx}
              type="button"
              className={`relative z-10 py-1.5 px-1 rounded-full text-center transition-colors duration-tab-slide ${stageIdx === idx
                ? 'text-white dark:text-[#261104] font-bold'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant font-medium'
                }`}
              onClick={() => handleTabClick(idx)}
            >
              <span className="font-label text-label-sm tabular-nums">
                {stageLabels[idx]} {stageCounts[idx]}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Kanban Columns (Horizontal Snap Scroll with Scroll Listener) */}
      <section
        ref={kanbanRef}
        onScroll={handleKanbanScroll}
        className="stagger-2 flex gap-gutter-md overflow-x-auto no-scrollbar pb-gutter-md snap-x snap-mandatory scroll-smooth -mx-page-margin px-page-margin"
      >
        {stages.map((st, idx) => {
          const colIdeas = ideas.filter((i) => i.status === st)
          return (
            <div
              key={st}
              className="w-72 shrink-0 snap-start rounded-lg bg-light-surface-container-low/80 dark:bg-dark-surface-container-low/80 border border-light-outline-variant/60 dark:border-dark-outline-variant/60 p-gutter-md flex flex-col gap-gutter-md"
            >
              <header className="flex items-center justify-between pb-gutter-sm border-b border-light-outline-variant/50 dark:border-dark-outline-variant/50">
                <div className="flex items-center gap-gutter-sm">
                  <span className="w-2 h-2 rounded-full bg-light-primary dark:bg-dark-primary" />
                  <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                    {stageLabels[idx]}
                  </h2>
                </div>
                <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  {String(colIdeas.length).padStart(2, '0')}
                </span>
              </header>

              {colIdeas.length === 0 ? (
                <div className="py-6 text-center text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <small className="font-body text-body-sm">No ideas in this stage yet.</small>
                </div>
              ) : (
                colIdeas.map((idea) => (
                  <SwipeableCard
                    key={idea.id}
                    onSwipeLeft={() => onSwipeDelete(idea.id)}
                    onSwipeRight={() => onSwipePrioritize(idea.id)}
                    leftLabel="Trash"
                    rightLabel={idea.isPinned ? 'Unpin' : 'Pin'}
                  >
                    <div
                      role="button"
                      tabIndex={0}
                      className={`tap-feedback rounded-md p-gutter-md flex flex-col gap-gutter-sm shadow-sm transition-transform duration-state-change cursor-pointer border ${idea.isPinned
                        ? 'border-amber-500/60 bg-amber-50/30 dark:bg-amber-950/20'
                        : idea.isResurfaced
                          ? 'resurface-pulse border-light-tertiary/40 dark:border-dark-tertiary/40 bg-light-surface-container-lowest dark:bg-dark-surface-container'
                          : 'border-light-outline-variant/60 dark:border-dark-outline-variant/60 bg-light-surface-container-lowest dark:bg-dark-surface-container'
                        }`}
                      onClick={() => onSelectIdea(idea)}
                    >
                      <div className="flex items-center justify-between gap-gutter-xs">
                        <div className="flex items-center gap-1">
                          {idea.isPinned && (
                            <span className="material-symbols-outlined text-[15px] text-amber-600 dark:text-amber-400">
                              push_pin
                            </span>
                          )}
                          <span
                            className={`font-mono text-[10px] uppercase px-1.5 py-0.5 rounded-sm border ${idea.isResurfaced
                              ? 'border-light-tertiary/30 dark:border-dark-tertiary/30 text-light-tertiary dark:text-dark-tertiary'
                              : 'border-light-outline-variant/40 text-light-primary dark:text-dark-primary'
                              }`}
                          >
                            {idea.tagCategory || (idea.isResurfaced ? `RESURFACE · ${idea.daysAgo || 18}D` : 'NOTE')}
                          </span>
                        </div>
                        <div className="flex items-center gap-1">
                          {idea.audioRecording && (
                            <span className="material-symbols-outlined text-[15px] text-light-primary dark:text-dark-primary">
                              mic
                            </span>
                          )}
                          <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                            {idea.duration || '0:30'}
                          </span>
                        </div>
                      </div>

                      <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                        {idea.title}
                      </h3>
                      <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty line-clamp-2">
                        {idea.note}
                      </p>

                      {/* Audio voice recording player attached */}
                      {idea.audioRecording && (
                        <div
                          className="mt-1 p-2 rounded bg-light-surface-container dark:bg-dark-surface-container-high flex items-center gap-2"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <audio controls src={idea.audioRecording.dataUrl} className="w-full h-8" />
                        </div>
                      )}
                    </div>
                  </SwipeableCard>
                ))
              )}
            </div>
          )
        })}
      </section>
    </>
  )
}

/* =========================================================================
   TRASH SCREEN (Retrievable Trash with 14-day Auto-Purge)
   ========================================================================= */
function TrashScreen({
  trashedIdeas,
  onRestore,
  onDeleteForever,
  onClose,
}: {
  trashedIdeas: Idea[]
  onRestore: (id: string) => void
  onDeleteForever: (id: string) => void
  onClose: () => void
}) {
  return (
    <>
      <section className="flex items-center justify-between">
        <div className="flex flex-col gap-gutter-xs">
          <span className="font-mono text-mono-sm uppercase text-light-error dark:text-dark-error">
            TRASH AREA · 14-DAY RETENTION
          </span>
          <h1 className="font-headline text-display-lg-mobile text-light-on-surface dark:text-dark-on-surface">Trash</h1>
        </div>
        <button
          type="button"
          className="tap-feedback px-gutter-md py-gutter-xs rounded-full border border-light-outline-variant font-label text-label-md"
          onClick={onClose}
        >
          Back
        </button>
      </section>

      <div className="p-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/60 text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
        <p>Deleted ideas are retained here for 14 days before being permanently removed.</p>
      </div>

      <div className="flex flex-col gap-3">
        {trashedIdeas.length === 0 ? (
          <div className="py-12 text-center text-light-on-surface-variant dark:text-dark-on-surface-variant">
            <span className="material-symbols-outlined text-4xl mb-2 opacity-50">delete_outline</span>
            <p className="font-body text-body-md">Your trash is empty.</p>
          </div>
        ) : (
          trashedIdeas.map((idea) => {
            const deletedTime = idea.deletedAt ? new Date(idea.deletedAt).getTime() : new Date().getTime()
            const daysLeft = Math.max(1, 14 - Math.floor((new Date().getTime() - deletedTime) / (1000 * 60 * 60 * 24)))

            return (
              <article
                key={idea.id}
                className="card card-elevated p-3 border-l-4 border-l-light-error flex flex-col gap-2"
              >
                <div className="flex items-center justify-between">
                  <span className="font-title text-title-md">{idea.title || 'Untitled idea'}</span>
                  <span className="font-mono text-[10px] uppercase text-light-error dark:text-dark-error">
                    Auto-purges in {daysLeft}d
                  </span>
                </div>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant line-clamp-2">
                  {idea.note}
                </p>
                <div className="pt-2 border-t border-light-outline-variant/40 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    className="btn-pill-sm text-light-primary dark:text-dark-primary border-light-primary"
                    onClick={() => onRestore(idea.id)}
                  >
                    Restore
                  </button>
                  <button
                    type="button"
                    className="btn-pill-sm text-light-error dark:text-dark-error border-light-error"
                    onClick={() => onDeleteForever(idea.id)}
                  >
                    Delete Forever
                  </button>
                </div>
              </article>
            )
          })
        )}
      </div>
    </>
  )
}

/* =========================================================================
   3. CALENDAR SCREEN (Responsive Months, Color Dots & Date Planning Popup)
   ========================================================================= */
function CalendarScreen({
  ideas,
  onSelectIdea,
  onScheduleIdea,
  onSwipeComplete,
  onSwipeDelete,
}: {
  ideas: Idea[]
  onSelectIdea: (i: Idea) => void
  onScheduleIdea: (date: string, ideaOrNew: string | { title: string; note: string; time: string }) => void
  onSwipeComplete: (id: string) => void
  onSwipeDelete: (id: string) => void
}) {
  // Real date state for month navigation
  const [calendarDate, setCalendarDate] = useState(() => new Date(2026, 10, 1)) // Nov 2026
  const [selectedPlanDate, setSelectedPlanDate] = useState<string | null>(null)

  const daysHeader = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

  const year = calendarDate.getFullYear()
  const month = calendarDate.getMonth()

  // Month navigation
  const prevMonth = () => {
    setCalendarDate(new Date(year, month - 1, 1))
  }
  const nextMonth = () => {
    setCalendarDate(new Date(year, month + 1, 1))
  }

  const monthName = calendarDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })

  // Days in month calculation
  const totalDays = new Date(year, month + 1, 0).getDate()
  const firstDayIndex = (new Date(year, month, 1).getDay() + 6) % 7 // Monday = 0
  const emptyLead = Array.from({ length: firstDayIndex })
  const daysInMonth = Array.from({ length: totalDays }, (_, i) => i + 1)

  // Map ideas to scheduled dates
  const eventsByDate = useMemo(() => {
    const map: Record<string, { idea: Idea; urgency: EventUrgency }[]> = {}
    ideas.forEach((idea) => {
      if (idea.scheduledFor) {
        if (!map[idea.scheduledFor]) map[idea.scheduledFor] = []
        map[idea.scheduledFor].push({ idea, urgency: getEventUrgency(idea) })
      }
    })
    return map
  }, [ideas])

  // All scheduled ledger items
  const scheduledLedger = useMemo(() => {
    return ideas
      .filter((i) => i.scheduledFor)
      .sort((a, b) => (a.scheduledFor! > b.scheduledFor! ? 1 : -1))
  }, [ideas])

  const counts = useMemo(() => {
    const posted = ideas.filter((i) => i.status === 'posted').length
    const planned = ideas.filter((i) => i.scheduledFor && i.status !== 'posted').length
    return { posted, planned }
  }, [ideas])

  return (
    <>
      {/* Month Header with Responsive Navigation */}
      <section className="stagger-1 flex items-end justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <span className="inline-flex items-center gap-gutter-xs font-mono text-mono-sm uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
            <svg
              className="w-3.5 h-3.5 text-light-primary dark:text-dark-primary"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.3"
              aria-hidden="true"
            >
              <path d="M10.5 2.5A5.5 5.5 0 1 0 13.5 11.5A4.5 4.5 0 0 1 10.5 2.5Z" />
            </svg>
            {counts.posted} POSTED · {counts.planned} PLANNED
          </span>
          <h1 className="font-headline text-display-lg-mobile text-light-on-surface dark:text-dark-on-surface">
            {monthName}
          </h1>
        </div>
        <div className="flex items-center gap-gutter-xs">
          <button
            type="button"
            aria-label="Previous month"
            className="tap-feedback w-9 h-9 rounded-full border border-light-outline-variant/70 dark:border-dark-outline-variant/70 flex items-center justify-center text-light-on-surface dark:text-dark-on-surface transition-transform duration-state-change"
            onClick={prevMonth}
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              chevron_left
            </span>
          </button>
          <button
            type="button"
            aria-label="Next month"
            className="tap-feedback w-9 h-9 rounded-full border border-light-outline-variant/70 dark:border-dark-outline-variant/70 flex items-center justify-center text-light-on-surface dark:text-dark-on-surface transition-transform duration-state-change"
            onClick={nextMonth}
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              chevron_right
            </span>
          </button>
        </div>
      </section>

      {/* Nourify-Style Publishing Balance Matrix (Soil Brown Filled Blocks + Hatched Empty) */}
      <section className="stagger-2 card card-elevated p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-[#F3EDE4] dark:bg-[#2D2620] text-[#5C2E0E] dark:text-[#D4B292] flex items-center justify-center">
              <span className="material-symbols-outlined text-[17px]">equalizer</span>
            </div>
            <span className="font-title text-title-md">Weekly Output Balance</span>
          </div>
          <span className="font-headline font-extrabold text-lg tabular-nums">
            {counts.posted} <span className="text-xs font-medium text-light-on-surface-variant">/ {counts.posted + counts.planned} Posts</span>
          </span>
        </div>

        <div className="grid grid-cols-5 gap-2">
          {[
            { label: 'Mon', filled: 3 },
            { label: 'Tue', filled: 5 },
            { label: 'Wed', filled: 4 },
            { label: 'Thu', filled: 3 },
            { label: 'Fri', filled: 2 },
          ].map((col) => (
            <div key={col.label} className="flex flex-col-reverse gap-1">
              {[1, 2, 3, 4, 5].map((lvl) => (
                <div
                  key={lvl}
                  className={`h-4 rounded-[5px] ${lvl <= col.filled ? 'bg-[#5C2E0E] dark:bg-[#DFB693]' : 'hatched-block'
                    }`}
                />
              ))}
              <span className="text-[10px] font-mono text-center text-light-on-surface-variant mt-1">
                {col.label}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Almanac Calendar Grid */}
      <section className="stagger-2 card card-elevated p-gutter-md flex flex-col gap-gutter-sm">
        <div className="grid grid-cols-7 text-center pb-gutter-xs border-b border-light-outline-variant/50 dark:border-dark-outline-variant/50">
          {daysHeader.map((d, idx) => (
            <span key={idx} className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {d}
            </span>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-y-gutter-sm text-center">
          {emptyLead.map((_, i) => (
            <span key={`empty-${i}`} />
          ))}

          {daysInMonth.map((day) => {
            const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
            const isToday = dateStr === REFERENCE_DATE
            const dayEvents = eventsByDate[dateStr] || []

            return (
              <div
                key={day}
                role="button"
                tabIndex={0}
                className={`flex flex-col items-center py-gutter-xs cursor-pointer rounded transition-colors hover:bg-light-surface-container dark:hover:bg-dark-surface-container ${isToday
                  ? 'rounded-md bg-light-primary/10 dark:bg-dark-primary/15 border border-light-primary/40 dark:border-dark-primary/40 sage-glow'
                  : ''
                  }`}
                onClick={() => setSelectedPlanDate(dateStr)}
              >
                <span
                  className={`font-mono text-mono-sm tabular-nums ${isToday
                    ? 'font-semibold text-light-primary dark:text-dark-primary'
                    : 'text-light-on-surface dark:text-dark-on-surface'
                    }`}
                >
                  {day}
                </span>

                {/* Color-coded event dots */}
                <div className="flex items-center justify-center gap-1 mt-1 min-h-[6px]">
                  {dayEvents.map(({ idea, urgency }) => {
                    const badge = getUrgencyBadge(urgency)
                    return <span key={idea.id} className={`w-1.5 h-1.5 rounded-full ${badge.dotClass}`} />
                  })}
                </div>
              </div>
            )
          })}
        </div>

        {/* Color Code Legend */}
        <div className="pt-gutter-sm border-t border-light-outline-variant/50 dark:border-dark-outline-variant/50 grid grid-cols-2 gap-2 text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant font-mono">
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full event-dot-orange" />
            <span>Due (Today)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full event-dot-yellow" />
            <span>Approaching (&lt;48h)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full event-dot-red" />
            <span>Missed / Overdue</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full event-dot-green" />
            <span>Completed (Posted)</span>
          </div>
        </div>
      </section>

      {/* Schedule Ledger with Color Edge & Swipe */}
      <section className="flex flex-col gap-gutter-sm">
        <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant">
          SCHEDULE LEDGER (SWIPE TO POST OR REMOVE)
        </span>

        {scheduledLedger.length === 0 ? (
          <p className="text-body-sm text-light-on-surface-variant text-center py-4">No scheduled events.</p>
        ) : (
          scheduledLedger.map((idea) => {
            const urgency = getEventUrgency(idea)
            const badge = getUrgencyBadge(urgency)

            return (
              <SwipeableCard
                key={idea.id}
                onSwipeLeft={() => onSwipeDelete(idea.id)}
                onSwipeRight={() => onSwipeComplete(idea.id)}
                leftLabel="Trash"
                rightLabel="Post"
              >
                <article
                  role="button"
                  tabIndex={0}
                  className={`card card-elevated ${badge.edgeClass} p-3 flex items-center justify-between gap-gutter-md cursor-pointer tap-feedback`}
                  onClick={() => onSelectIdea(idea)}
                >
                  <div className="flex flex-col gap-1">
                    <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                      {idea.scheduledFor} {idea.scheduledTime ? `· ${idea.scheduledTime}` : ''}
                    </span>
                    <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                      {idea.title}
                    </h2>
                  </div>
                  <span className={`font-mono text-[10px] uppercase px-2 py-0.5 rounded ${badge.badgeClass}`}>
                    {badge.label}
                  </span>
                </article>
              </SwipeableCard>
            )
          })
        )}
      </section>

      {/* Date Planning Popup Modal */}
      {selectedPlanDate && (
        <PlanDateModal
          date={selectedPlanDate}
          ideas={ideas.filter((i) => !i.isDeleted)}
          onClose={() => setSelectedPlanDate(null)}
          onScheduleIdea={(chosen) => {
            onScheduleIdea(selectedPlanDate, chosen)
            setSelectedPlanDate(null)
          }}
        />
      )}
    </>
  )
}

/* Modal for planning on a specific date */
function PlanDateModal({
  date,
  ideas,
  onClose,
  onScheduleIdea,
}: {
  date: string
  ideas: Idea[]
  onClose: () => void
  onScheduleIdea: (chosen: string | { title: string; note: string; time: string }) => void
}) {
  const [mode, setMode] = useState<'pick' | 'new'>('pick')
  const [selectedIdeaId, setSelectedIdeaId] = useState(ideas[0]?.id || '')
  const [newTitle, setNewTitle] = useState('')
  const [newNote, setNewNote] = useState('')
  const [newTime, setNewTime] = useState('13:00')

  const unscheduledIdeas = ideas.filter((i) => i.status !== 'posted')

  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="w-full max-w-sm bg-light-surface dark:bg-dark-surface rounded-xl p-5 border border-light-outline-variant/60 shadow-xl flex flex-col gap-4"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between border-b border-light-outline-variant/40 pb-2">
          <div>
            <span className="font-mono text-[11px] text-light-primary uppercase">PLAN FOR DATE</span>
            <h3 className="font-headline text-headline-md">{date}</h3>
          </div>
          <button type="button" onClick={onClose} className="icon-btn w-8 h-8">
            <span className="material-symbols-outlined text-title-md">close</span>
          </button>
        </header>

        <div className="grid grid-cols-2 p-1 rounded-full bg-light-surface-container dark:bg-dark-surface-container gap-1">
          <button
            type="button"
            className={`py-1 rounded-full font-label text-label-sm ${mode === 'pick' ? 'bg-light-surface-lowest text-light-primary font-semibold shadow-sm' : ''
              }`}
            onClick={() => setMode('pick')}
          >
            Pick from Bank
          </button>
          <button
            type="button"
            className={`py-1 rounded-full font-label text-label-sm ${mode === 'new' ? 'bg-light-surface-lowest text-light-primary font-semibold shadow-sm' : ''
              }`}
            onClick={() => setMode('new')}
          >
            Create New
          </button>
        </div>

        {mode === 'pick' ? (
          <div className="flex flex-col gap-3">
            <label className="flex flex-col gap-1">
              <span className="font-mono text-mono-sm text-light-on-surface-variant">SELECT IDEA</span>
              <select
                className="p-2 rounded border border-light-outline-variant/60 bg-light-surface-container-low text-body-md"
                value={selectedIdeaId}
                onChange={(e) => setSelectedIdeaId(e.target.value)}
              >
                {unscheduledIdeas.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.title} ({i.status})
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="btn-primary py-2 mt-2"
              onClick={() => {
                if (selectedIdeaId) onScheduleIdea(selectedIdeaId)
              }}
            >
              Schedule for {date}
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-2.5">
            <input
              type="text"
              placeholder="Post title"
              className="p-2 rounded border border-light-outline-variant/60 bg-light-surface-container-low text-body-md"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
            />
            <textarea
              placeholder="Notes or hook..."
              rows={2}
              className="p-2 rounded border border-light-outline-variant/60 bg-light-surface-container-low text-body-md"
              value={newNote}
              onChange={(e) => setNewNote(e.target.value)}
            />
            <label className="flex items-center justify-between text-body-sm">
              <span className="font-mono text-mono-sm">TIME</span>
              <input
                type="time"
                className="p-1 rounded border border-light-outline-variant/60 bg-light-surface-container-low font-mono"
                value={newTime}
                onChange={(e) => setNewTime(e.target.value)}
              />
            </label>
            <button
              type="button"
              className="btn-primary py-2 mt-2"
              onClick={() => {
                if (newTitle.trim()) {
                  onScheduleIdea({ title: newTitle.trim(), note: newNote, time: newTime })
                }
              }}
            >
              Add Scheduled Post
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

/* =========================================================================
   4. STREAK SCREEN (With Scheduled Posting Fulfillment Log)
   ========================================================================= */
function StreakScreen({
  profile,
  ideas,
  onToggleFreeze,
}: {
  profile: Profile
  ideas: Idea[]
  onToggleFreeze: () => void
}) {
  const [freezeUsed, setFreezeUsed] = useState(false)

  // Ideas actually posted on scheduled posting days
  const postedIdeas = useMemo(() => {
    return ideas.filter((i) => i.status === 'posted')
  }, [ideas])

  // Count scheduled posts on rhythm
  const scheduledFulfillments = postedIdeas.length

  const weekDays = [
    { label: 'M', state: 'empty' },
    { label: 'T', state: 'check' },
    { label: 'W', state: 'empty' },
    { label: 'T', state: 'check' },
    { label: 'F', state: 'today' },
    { label: 'S', state: 'empty' },
    { label: 'S', state: 'dashed' },
  ]

  return (
    <>
      {/* Page Header */}
      <section className="stagger-1 flex flex-col gap-gutter-xs">
        <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant">
          SCHEDULED POSTING RHYTHM · {profile.weeklyGoal} / WEEK
        </span>
        <h1 className="font-headline text-display-lg-mobile text-light-on-surface dark:text-dark-on-surface">
          Studio Rhythm
        </h1>
      </section>

      {/* Hero Nourify-Inspired Segmented Radial Ring (Cohesive Soil & Warm Earth Spectrum) */}
      <section className="stagger-1 card card-elevated p-6 flex flex-col items-center text-center gap-4">
        <div className="w-full flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-[#F3EDE4] dark:bg-[#2D2620] text-[#5C2E0E] dark:text-[#D4B292] flex items-center justify-center">
              <span className="material-symbols-outlined text-[17px]">local_fire_department</span>
            </div>
            <span className="font-title text-title-md">Posting Rhythm</span>
          </div>
          <span className="font-mono text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#F3EDE4] dark:bg-[#2D2620] text-[#5C2E0E] dark:text-[#D4B292]">
            ON TRACK
          </span>
        </div>

        <div className="relative w-52 h-52 flex items-center justify-center">
          <svg className="w-52 h-52" viewBox="0 0 200 200" aria-hidden="true">
            {Array.from({ length: 28 }).map((_, i) => {
              const angle = (i * 360) / 28 - 90
              const rad = (angle * Math.PI) / 180
              const x1 = 100 + Math.cos(rad) * 68
              const y1 = 100 + Math.sin(rad) * 68
              const x2 = 100 + Math.cos(rad) * 86
              const y2 = 100 + Math.sin(rad) * 86
              let color = profile.dark ? '#302B27' : '#E5E1D8'
              if (i < 8) color = '#4E260A'
              else if (i < 16) color = '#8B552B'
              else if (i < 22) color = '#C49B76'
              return (
                <line
                  key={i}
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={color}
                  strokeWidth="8"
                  strokeLinecap="round"
                />
              )
            })}

            {Array.from({ length: 18 }).map((_, i) => {
              const angle = (i * 360) / 18 - 90
              const rad = (angle * Math.PI) / 180
              const cx = 100 + Math.cos(rad) * 48
              const cy = 100 + Math.sin(rad) * 48
              return (
                <circle
                  key={`dot-${i}`}
                  cx={cx}
                  cy={cy}
                  r={i < 12 ? 3 : 2}
                  fill={i < 12 ? (profile.dark ? '#D4B292' : '#5C2E0E') : (profile.dark ? '#3B3530' : '#D6D2C9')}
                />
              )
            })}
          </svg>

          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="font-headline text-3xl font-extrabold text-light-on-surface dark:text-dark-on-surface tabular-nums">
              {profile.streakDays}
            </span>
            <span className="text-[11px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Days Shipped
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-4 text-[11px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#4E260A]" /> Short-form
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#8B552B]" /> Scripts
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#C49B76]" /> Scheduled
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#E5E1D8] dark:bg-[#302B27]" /> Target ({profile.weeklyGoal}/wk)
          </span>
        </div>

        <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-prose text-pretty pt-1">
          Streak counts only when you publish on scheduled posting days—never for passive visits.
        </p>
      </section>

      {/* Scheduled Posts Log */}
      <section className="stagger-2 flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant">
            POSTED ON SCHEDULE ({postedIdeas.length})
          </span>
          <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary">
            RHYTHM LOG
          </span>
        </div>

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

      {/* Freeze Credits Card */}
      <article className="stagger-2 rounded-lg bg-light-surface-container-low/90 dark:bg-dark-surface-container/90 border border-light-outline-variant/60 dark:border-dark-outline-variant/60 p-gutter-lg flex flex-col gap-gutter-md">
        <header className="flex items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm">
            <span className="material-symbols-outlined text-title-lg text-light-tertiary dark:text-dark-tertiary" aria-hidden="true">
              ac_unit
            </span>
            <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">Freeze credits</h2>
          </div>
          <span className="font-mono text-mono-sm text-light-tertiary dark:text-dark-tertiary tabular-nums">
            {freezeUsed ? `${profile.freezeCredits - 1} OF 3 LEFT` : `${profile.freezeCredits} OF 3 LEFT`}
          </span>
        </header>

        <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
          Pause your posting rhythm for a busy shoot or rest day without breaking your posting streak.
        </p>

        <footer className="pt-gutter-sm border-t border-light-outline-variant/50 dark:border-dark-outline-variant/50 flex items-center justify-between">
          <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            REFILLS DEC 1
          </span>
          <button
            type="button"
            className="tap-feedback px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md text-light-on-surface dark:text-dark-on-surface transition-transform duration-state-change ease-state-change"
            onClick={() => {
              setFreezeUsed(!freezeUsed)
              onToggleFreeze()
            }}
          >
            <span>{freezeUsed ? 'Rhythm paused · Undo' : 'Use freeze credit'}</span>
          </button>
        </footer>
      </article>
    </>
  )
}

/* =========================================================================
   5. CLAUDE SCREEN (RENAMED TO STUDIO AI / CREATIVE LAB WITH CHAT SESSIONS & IDEA PICKER)
   ========================================================================= */
function ClaudeScreen({
  aiName,
  sessions,
  ideas,
  onSaveSessions,
  onMoveToScripted,
}: {
  aiName: string
  sessions: ChatSession[]
  ideas: Idea[]
  onSaveSessions: React.Dispatch<React.SetStateAction<ChatSession[]>>
  onMoveToScripted: (hook: string, note: string) => void
}) {
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null)
  const [showNewChatPicker, setShowNewChatPicker] = useState(false)
  const [pickerCategory, setPickerCategory] = useState<Status>('seed')
  const [inputText, setInputText] = useState('')

  const activeSession = sessions.find((s) => s.id === activeSessionId)

  const handleStartNewSessionWithIdea = (idea?: Idea) => {
    const newSession: ChatSession = {
      id: crypto.randomUUID(),
      title: idea ? `Studio: ${idea.title}` : 'Studio Session',
      ideaId: idea?.id,
      ideaTitle: idea?.title,
      createdAt: new Date().toISOString().slice(0, 10),
      updatedAt: 'Just now',
      messages: idea
        ? [
          {
            id: crypto.randomUUID(),
            sender: 'claude',
            text: `I've pulled up your idea "${idea.title}". Would you like to craft a 2-second hook, design an ASMR shot list, or structure the beats?`,
            timestamp: 'Just now',
            hook: idea.hook,
          },
        ]
        : [
          {
            id: crypto.randomUUID(),
            sender: 'claude',
            text: "Welcome to your studio brainstorm. What creative concept are you developing today?",
            timestamp: 'Just now',
          },
        ],
    }

    onSaveSessions((prev) => [newSession, ...prev])
    setActiveSessionId(newSession.id)
    setShowNewChatPicker(false)
  }

  const handleSendMessage = () => {
    if (!inputText.trim() || !activeSessionId) return
    const userText = inputText.trim()
    setInputText('')

    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      sender: 'user',
      text: userText,
      timestamp: 'Just now',
    }

    const aiMsg: ChatMessage = {
      id: crypto.randomUUID(),
      sender: 'claude',
      text: `Here is a studio concept around: "${userText}"`,
      timestamp: 'Just now',
      hook: `"Stop scrolling—here is the exact breakdown for ${userText.toLowerCase()}."`,
      shotList: [
        '0:03 · Direct opening hook to the lens',
        '0:12 · Close-up demonstration in natural light',
        '0:24 · Concise action takeaway for creators',
      ],
      isDraft: true,
    }

    onSaveSessions((prev) =>
      prev.map((s) =>
        s.id === activeSessionId
          ? {
            ...s,
            updatedAt: 'Just now',
            messages: [...s.messages, userMsg, aiMsg],
          }
          : s
      )
    )
  }

  return (
    <>
      {/* Session View or List View */}
      {activeSession ? (
        <div className="flex flex-col gap-4">
          <header className="flex items-center justify-between border-b border-light-outline-variant/50 pb-2">
            <button
              type="button"
              className="flex items-center gap-1 font-label text-label-md text-light-primary"
              onClick={() => setActiveSessionId(null)}
            >
              <span className="material-symbols-outlined text-title-md">arrow_back</span>
              <span>All Sessions</span>
            </button>
            <span className="font-mono text-mono-sm text-light-on-surface-variant line-clamp-1 max-w-[180px]">
              {activeSession.title}
            </span>
          </header>

          {/* Messages */}
          <div className="flex flex-col gap-3">
            {activeSession.messages.map((msg) =>
              msg.sender === 'user' ? (
                <div key={msg.id} className="chat-bubble-user text-body-md self-end">
                  {msg.text}
                </div>
              ) : (
                <article key={msg.id} className="card card-elevated p-3.5 flex flex-col gap-2">
                  <header className="flex items-center justify-between">
                    <span className="font-mono text-mono-sm uppercase text-light-primary">
                      {aiName.toUpperCase()} · DRAFT
                    </span>
                    <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                      {msg.timestamp}
                    </span>
                  </header>

                  <p className="font-body text-body-md">{msg.text}</p>

                  {msg.hook && (
                    <div className="p-2 rounded bg-light-surface-container dark:bg-dark-surface-container">
                      <span className="font-mono text-[10px] uppercase text-light-on-surface-variant">
                        HOOK (0:00–0:04)
                      </span>
                      <p className="font-body text-body-md font-semibold">{msg.hook}</p>
                    </div>
                  )}

                  {msg.shotList && (
                    <div className="pt-2 border-t border-light-outline-variant/40 flex flex-col gap-1 text-body-sm">
                      <span className="font-mono text-[10px] uppercase text-light-on-surface-variant">
                        SHOT LIST
                      </span>
                      {msg.shotList.map((s, idx) => (
                        <p key={idx} className="font-mono text-mono-sm text-light-on-surface-variant">
                          {s}
                        </p>
                      ))}
                    </div>
                  )}

                  <footer className="pt-2 border-t border-light-outline-variant/40 flex items-center justify-between">
                    <button
                      type="button"
                      className="font-label text-label-md text-light-on-surface-variant"
                      onClick={() => {
                        if (navigator.clipboard) {
                          navigator.clipboard.writeText(`${msg.hook || ''}\n\n${msg.shotList?.join('\n') || ''}`)
                        }
                      }}
                    >
                      Copy Script
                    </button>
                    <button
                      type="button"
                      className="btn-secondary py-1 px-3 text-label-sm border-light-primary text-light-primary"
                      onClick={() => onMoveToScripted(msg.hook || activeSession.title, msg.text)}
                    >
                      Move to Scripted
                    </button>
                  </footer>
                </article>
              )
            )}
          </div>

          {/* Composer */}
          <div className="composer-bar sticky bottom-20">
            <input
              type="text"
              placeholder={`Ask ${aiName}...`}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
            />
            <button
              type="button"
              className="w-8 h-8 rounded-full bg-light-primary text-white flex items-center justify-center shrink-0"
              onClick={handleSendMessage}
            >
              <span className="material-symbols-outlined text-title-md">arrow_upward</span>
            </button>
          </div>
        </div>
      ) : (
        /* Sessions List View */
        <div className="flex flex-col gap-4 relative">
          <header className="flex items-center justify-between border-b border-light-outline-variant/50 pb-3">
            <div className="flex flex-col gap-0.5">
              <span className="font-mono text-mono-sm uppercase text-light-primary">CREATIVE LAB</span>
              <h1 className="font-headline text-display-lg-mobile">{aiName}</h1>
            </div>
            <span className="inline-flex items-center gap-1 font-mono text-[11px] px-2 py-0.5 rounded-full bg-light-surface-container border border-light-outline-variant/60">
              <span className="w-2 h-2 rounded-full bg-light-primary orb-breathe" />
              READY
            </span>
          </header>

          <div className="flex flex-col gap-2">
            <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
              PAST SESSIONS ({sessions.length})
            </span>

            {sessions.map((session) => (
              <article
                key={session.id}
                role="button"
                tabIndex={0}
                className="card card-elevated p-3.5 flex flex-col gap-1 cursor-pointer tap-feedback hover:border-light-primary"
                onClick={() => setActiveSessionId(session.id)}
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-title text-title-md">{session.title}</h3>
                  <span className="font-mono text-[11px] text-light-on-surface-variant">
                    {session.updatedAt}
                  </span>
                </div>
                {session.ideaTitle && (
                  <span className="font-mono text-[10px] text-light-primary">
                    Linked to: {session.ideaTitle}
                  </span>
                )}
                <p className="font-body text-body-sm text-light-on-surface-variant line-clamp-1">
                  {session.messages[session.messages.length - 1]?.text || 'No messages yet.'}
                </p>
              </article>
            ))}
          </div>

          {/* Floating Animated New Chat Button (Soil Brown) */}
          <button
            type="button"
            aria-label="Start new session"
            className="fab-pulse fixed bottom-24 right-6 z-40 w-14 h-14 rounded-full bg-[#5C2E0E] dark:bg-[#DFB693] text-white dark:text-[#261104] flex items-center justify-center shadow-2xl transition-transform"
            onClick={() => setShowNewChatPicker(true)}
          >
            <span className="material-symbols-outlined text-3xl">auto_awesome</span>
          </button>
        </div>
      )}

      {/* New Session Picker Modal with 4 Categories */}
      {showNewChatPicker && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setShowNewChatPicker(false)}>
          <div
            className="w-full max-w-sm bg-light-surface dark:bg-dark-surface rounded-xl p-5 border border-light-outline-variant/60 shadow-xl flex flex-col gap-4 max-h-[85vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="flex items-center justify-between border-b border-light-outline-variant/40 pb-2">
              <div>
                <span className="font-mono text-[11px] text-light-primary uppercase">NEW SESSION</span>
                <h3 className="font-headline text-headline-md">Select Topic</h3>
              </div>
              <button type="button" onClick={() => setShowNewChatPicker(false)} className="icon-btn w-8 h-8">
                <span className="material-symbols-outlined text-title-md">close</span>
              </button>
            </header>

            <button
              type="button"
              className="p-3 rounded-lg border border-dashed border-light-primary/60 text-light-primary font-label text-label-md flex items-center justify-center gap-2 tap-feedback hover:bg-light-primary/10"
              onClick={() => handleStartNewSessionWithIdea(undefined)}
            >
              <span className="material-symbols-outlined">chat</span>
              Freeform Studio Brainstorm
            </button>

            <span className="font-mono text-[11px] text-light-on-surface-variant uppercase text-center">
              — OR WORK ON AN EXISTING IDEA —
            </span>

            {/* 4 Category Filter Tabs */}
            <div className="grid grid-cols-4 p-1 rounded-full bg-light-surface-container dark:bg-dark-surface-container gap-1">
              {(['seed', 'sprouting', 'scripted', 'posted'] as Status[]).map((st) => {
                const count = ideas.filter((i) => i.status === st).length
                const labels: Record<Status, string> = { seed: 'Seed', sprouting: 'Sprout', scripted: 'Script', posted: 'Post' }
                return (
                  <button
                    key={st}
                    type="button"
                    className={`py-1 rounded-full font-label text-[11px] text-center ${pickerCategory === st
                      ? 'bg-light-surface-lowest text-light-primary font-semibold shadow-sm'
                      : 'text-light-on-surface-variant'
                      }`}
                    onClick={() => setPickerCategory(st)}
                  >
                    {labels[st]} {count}
                  </button>
                )
              })}
            </div>

            {/* Ideas in Category */}
            <div className="flex flex-col gap-2 max-h-52 overflow-y-auto">
              {ideas.filter((i) => i.status === pickerCategory).length === 0 ? (
                <p className="text-body-sm text-light-on-surface-variant text-center py-4">No ideas in this category.</p>
              ) : (
                ideas
                  .filter((i) => i.status === pickerCategory)
                  .map((idea) => (
                    <div
                      key={idea.id}
                      role="button"
                      tabIndex={0}
                      className="p-2.5 rounded-lg border border-light-outline-variant/60 bg-light-surface-container-low hover:border-light-primary cursor-pointer flex flex-col gap-0.5"
                      onClick={() => handleStartNewSessionWithIdea(idea)}
                    >
                      <h4 className="font-title text-title-md">{idea.title}</h4>
                      <p className="font-body text-[12px] text-light-on-surface-variant line-clamp-1">{idea.note}</p>
                    </div>
                  ))
              )}
            </div>
          </div>
        </div>
      )}
    </>
  )
}

/* =========================================================================
   6. SETTINGS SCREEN
   ========================================================================= */
function SettingsScreen({
  profile,
  setProfile,
  onClose,
  onExitToLanding,
  onReplaySplash,
}: {
  profile: Profile
  setProfile: React.Dispatch<React.SetStateAction<Profile>>
  onClose: () => void
  onExitToLanding?: () => void
  onReplaySplash?: () => void
}) {
  const accents: { id: AccentChoice; label: string; swatchClass: string }[] = [
    { id: 'sage', label: 'Soil', swatchClass: 'bg-[#5C2E0E]' },
    { id: 'terracotta', label: 'Clay', swatchClass: 'bg-accent-terracotta' },
    { id: 'slate', label: 'Slate', swatchClass: 'bg-[#4A5568]' },
    { id: 'ochre', label: 'Ochre', swatchClass: 'bg-accent-ochre' },
  ]

  return (
    <>
      {/* Page Header */}
      <section className="flex items-center justify-between">
        <div className="flex flex-col gap-gutter-xs">
          <span className="font-mono text-mono-sm uppercase text-[#5C2E0E] dark:text-[#DFB693]">
            LOAM STUDIO
          </span>
          <h1 className="font-headline text-display-lg-mobile text-light-on-surface dark:text-dark-on-surface">Settings</h1>
        </div>
        <button
          type="button"
          className="tap-feedback px-4 py-1.5 rounded-full bg-[#5C2E0E] dark:bg-[#DFB693] text-white dark:text-[#261104] font-label text-label-md"
          onClick={onClose}
        >
          Done
        </button>
      </section>

      {/* Full LOAM Identity Banner */}
      <section className="rounded-[22px] bg-[#FDF9EC] border border-[#EAD8C4] p-4 flex items-center justify-between gap-3 shadow-xs">
        <img src="/logos/loam-full.jpg" alt="LOAM" className="h-9 w-auto mix-blend-multiply" />
        <span className="font-mono text-[10px] font-bold uppercase px-2.5 py-1 rounded-full bg-[#5C2E0E] text-white">
          LOAM v1.1
        </span>
      </section>

      {/* Creator Identity Card */}
      <section className="rounded-lg bg-light-surface-container-lowest/90 dark:bg-dark-surface-container-low/90 border border-light-outline-variant/70 dark:border-dark-outline-variant/70 p-gutter-lg flex items-center justify-between gap-gutter-md">
        <div className="flex items-center gap-gutter-md">
          <div className="w-12 h-12 rounded-full bg-light-primary/10 dark:bg-dark-primary/15 border border-light-primary/30 dark:border-dark-primary/30 flex items-center justify-center font-headline text-headline-md text-light-primary dark:text-dark-primary">
            {profile.name[0]}
          </div>
          <div className="flex flex-col">
            <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">{profile.name}</span>
            <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {profile.handle} · {profile.weeklyGoal}/wk
            </span>
          </div>
        </div>
        <span className="font-mono text-mono-sm uppercase px-gutter-sm py-gutter-xs rounded-sm border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant">
          SOLO
        </span>
      </section>

      {/* AI Assistant Rename Option */}
      <section className="rounded-lg bg-light-surface-container-low/85 dark:bg-dark-surface-container/85 border border-light-outline-variant/60 dark:border-dark-outline-variant/60 p-gutter-lg flex flex-col gap-2">
        <h2 className="font-title text-title-md">AI Studio Name</h2>
        <input
          type="text"
          className="p-2 rounded border border-light-outline-variant/60 bg-light-surface-container-lowest text-body-md"
          value={profile.customAiName || 'Studio AI'}
          onChange={(e) => setProfile((p) => ({ ...p, customAiName: e.target.value }))}
        />
        <small className="font-body text-[11px] text-light-on-surface-variant">
          Personalize the name of your creative thinking partner.
        </small>
      </section>

      {/* Appearance: Light / Dark */}
      <section className="rounded-lg bg-light-surface-container-low/85 dark:bg-dark-surface-container/85 border border-light-outline-variant/60 dark:border-dark-outline-variant/60 p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">Appearance</h2>
          <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Switch between warm parchment and deep ink.
          </p>
        </div>
        <div className="grid grid-cols-2 p-gutter-xs rounded-full bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant/60 dark:border-dark-outline-variant/60 gap-gutter-xs">
          <button
            type="button"
            className={`py-gutter-sm rounded-full flex items-center justify-center gap-gutter-xs transition-colors ${!profile.dark
              ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-primary dark:text-dark-primary shadow-sm font-semibold'
              : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
              }`}
            onClick={() => setProfile((p) => ({ ...p, dark: false }))}
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              light_mode
            </span>
            <span className="font-label text-label-md">Parchment</span>
          </button>
          <button
            type="button"
            className={`py-gutter-sm rounded-full flex items-center justify-center gap-gutter-xs transition-colors ${profile.dark
              ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-primary dark:text-dark-primary shadow-sm font-semibold'
              : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
              }`}
            onClick={() => setProfile((p) => ({ ...p, dark: true }))}
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              dark_mode
            </span>
            <span className="font-label text-label-md">Deep Ink</span>
          </button>
        </div>
      </section>

      {/* Accent Choice */}
      <section className="rounded-lg bg-light-surface-container-low/85 dark:bg-dark-surface-container/85 border border-light-outline-variant/60 dark:border-dark-outline-variant/60 p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between">
          <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">Studio accent</h2>
          <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary uppercase">
            {profile.accent}
          </span>
        </div>
        <div className="grid grid-cols-4 gap-gutter-sm">
          {accents.map((acc) => (
            <button
              key={acc.id}
              type="button"
              className={`tap-feedback flex flex-col items-center gap-gutter-xs p-gutter-sm rounded-md transition-transform duration-state-change ${profile.accent === acc.id
                ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high border-2 border-light-primary dark:border-dark-primary'
                : 'border border-light-outline-variant/60 dark:border-dark-outline-variant/60'
                }`}
              onClick={() => setProfile((p) => ({ ...p, accent: acc.id }))}
            >
              <span className={`w-6 h-6 rounded-full ${acc.swatchClass}`} />
              <span className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
                {acc.label}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Visitor Landing Page & Session Management */}
      <section className="rounded-lg bg-light-surface-container-low/85 dark:bg-dark-surface-container/85 border border-light-outline-variant/60 dark:border-dark-outline-variant/60 p-gutter-lg flex flex-col gap-3">
        <div className="flex flex-col gap-gutter-xs">
          <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">Visitor View & Preview</h2>
          <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Preview what first-time visitors see before signing in, or test the landing page onboarding.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <button
            type="button"
            onClick={onExitToLanding}
            className="flex-1 tap-feedback py-2.5 px-4 rounded-full bg-[#5C2E0E] dark:bg-[#DFB693] text-white dark:text-[#261104] font-semibold text-xs flex items-center justify-center gap-2 hover:bg-[#472209] transition-colors"
          >
            <span className="material-symbols-outlined text-sm">public</span>
            <span>Visitor Landing Page</span>
          </button>
          {onReplaySplash && (
            <button
              type="button"
              onClick={onReplaySplash}
              className="tap-feedback py-2.5 px-4 rounded-full border border-light-outline-variant/80 dark:border-dark-outline-variant/80 bg-white dark:bg-[#1E1B18] text-light-on-surface dark:text-dark-on-surface font-semibold text-xs flex items-center justify-center gap-1.5 hover:bg-[#F3F4F6] transition-colors"
            >
              <span className="material-symbols-outlined text-sm">play_circle</span>
              <span>Replay Splash</span>
            </button>
          )}
        </div>
      </section>
    </>
  )
}

/* =========================================================================
   7. IDEA DRAWER / COMPOSER (With Speech-To-Text & Voice Recording)
   ========================================================================= */
function IdeaDrawer({
  idea,
  isNew,
  onClose,
  onSave,
  onDelete,
}: {
  idea: Idea
  isNew: boolean
  onClose: () => void
  onSave: (i: Idea) => void
  onDelete: (id: string) => void
}) {
  const [draft, setDraft] = useState<Idea>(idea)
  const [drawerTab, setDrawerTab] = useState<'details' | 'ai'>('details')

  // Speech-to-text state
  const [isListening, setIsListening] = useState(false)
  const recognitionRef = useRef<any>(null)

  // Voice recording state
  const [isRecording, setIsRecording] = useState(false)
  const [recordingSeconds, setRecordingSeconds] = useState(0)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const audioChunksRef = useRef<Blob[]>([])
  const recordingTimerRef = useRef<any>(null)

  // Clean up on unmount
  useEffect(() => {
    return () => {
      if (recognitionRef.current) recognitionRef.current.stop()
      if (recordingTimerRef.current) clearInterval(recordingTimerRef.current)
    }
  }, [])

  // 2.1: Live Speech to Text function
  const toggleSpeechRecognition = () => {
    if (isListening) {
      if (recognitionRef.current) recognitionRef.current.stop()
      setIsListening(false)
      return
    }

    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    if (!SpeechRecognition) {
      alert('Speech recognition is not supported in this browser. Please use the Voice Recording option.')
      return
    }

    try {
      const recognition = new SpeechRecognition()
      recognition.continuous = true
      recognition.interimResults = true
      recognition.lang = navigator.language || 'en-US'

      recognition.onstart = () => setIsListening(true)
      recognition.onend = () => setIsListening(false)
      recognition.onerror = () => setIsListening(false)

      recognition.onresult = (event: any) => {
        let transcript = ''
        for (let i = event.resultIndex; i < event.results.length; ++i) {
          transcript += event.results[i][0].transcript
        }
        if (transcript.trim()) {
          setDraft((prev) => ({
            ...prev,
            title: prev.title ? prev.title : transcript.slice(0, 40),
            note: prev.note ? `${prev.note} ${transcript}` : transcript,
          }))
        }
      }

      recognitionRef.current = recognition
      recognition.start()
    } catch {
      setIsListening(false)
    }
  }

  // 2.2: Voice Recording function
  const startVoiceRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      audioChunksRef.current = []
      const recorder = new MediaRecorder(stream)

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data)
      }

      recorder.onstop = () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' })
        const reader = new FileReader()
        reader.onloadend = () => {
          const base64Audio = reader.result as string
          setDraft((prev) => ({
            ...prev,
            audioRecording: {
              dataUrl: base64Audio,
              duration: recordingSeconds,
              recordedAt: new Date().toISOString(),
            },
          }))
        }
        reader.readAsDataURL(audioBlob)

        // Stop media tracks
        stream.getTracks().forEach((track) => track.stop())
        clearInterval(recordingTimerRef.current)
        setIsRecording(false)
        setRecordingSeconds(0)
      }

      mediaRecorderRef.current = recorder
      recorder.start()
      setIsRecording(true)

      setRecordingSeconds(0)
      recordingTimerRef.current = setInterval(() => {
        setRecordingSeconds((sec) => sec + 1)
      }, 1000)
    } catch {
      alert('Microphone access denied or not available.')
    }
  }

  const stopVoiceRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop()
    }
  }

  const deleteVoiceRecording = () => {
    setDraft((prev) => ({ ...prev, audioRecording: undefined }))
  }

  const generateScript = () => {
    const script = `HOOK\n${draft.hook || `Stop scrolling—this is for anyone wanting to ${draft.title.toLowerCase()}.`
      }\n\nSETUP\nTurn off the overhead lamp and setup your natural light right now.\n\nVALUE\nShare your three clearest lessons, each with a real example.\n\nCTA\nSave this for your next weekend studio session.`
    setDraft({ ...draft, script, duration: '0:30' })
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex justify-center" onClick={onClose}>
      <aside
        className="w-full max-w-md bg-light-surface dark:bg-dark-surface h-full flex flex-col shadow-2xl overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="px-page-margin py-gutter-md border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex items-center justify-between">
          <button
            type="button"
            className="w-9 h-9 rounded-full flex items-center justify-center text-light-on-surface dark:text-dark-on-surface"
            onClick={onClose}
          >
            <span className="material-symbols-outlined text-title-lg">close</span>
          </button>
          <span className="font-mono text-mono-sm uppercase px-gutter-sm py-gutter-xs rounded-sm border border-light-primary/30 text-light-primary dark:text-dark-primary">
            {draft.status.toUpperCase()}
          </span>
          <button
            type="button"
            className="tap-feedback px-gutter-md py-gutter-xs rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md"
            onClick={() => onSave(draft)}
          >
            Save
          </button>
        </header>

        <div className="p-page-margin flex flex-col gap-gutter-lg flex-1">
          <input
            className="w-full font-headline text-display-lg-mobile bg-transparent border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60 pb-gutter-xs outline-none text-light-on-surface dark:text-dark-on-surface"
            placeholder="What are you creating?"
            value={draft.title}
            onChange={(e) => setDraft({ ...draft, title: e.target.value })}
          />

          {/* Quick Capture Voice Toolbar: Speech-to-Text & Voice Recording */}
          <div className="p-3 rounded-lg border border-light-outline-variant/60 bg-light-surface-container-low dark:bg-dark-surface-container flex flex-col gap-2">
            <span className="font-mono text-[10px] uppercase text-light-on-surface-variant">
              QUICK CAPTURE OPTIONS
            </span>
            <div className="flex items-center gap-2">
              {/* 2.1: Speech-to-text toggle */}
              <button
                type="button"
                className={`flex-1 py-1.5 px-3 rounded-full text-label-sm font-label flex items-center justify-center gap-1.5 border transition-colors ${isListening
                  ? 'bg-red-500 text-white border-red-500 record-pulse'
                  : 'bg-light-surface-lowest dark:bg-dark-surface-container-high border-light-outline-variant/60 text-light-on-surface'
                  }`}
                onClick={toggleSpeechRecognition}
              >
                <span className="material-symbols-outlined text-[17px]">
                  {isListening ? 'graphic_eq' : 'mic'}
                </span>
                <span>{isListening ? 'Listening...' : 'Speech to Text'}</span>
              </button>

              {/* 2.2: Voice recorder button */}
              {!isRecording ? (
                <button
                  type="button"
                  className="flex-1 py-1.5 px-3 rounded-full text-label-sm font-label flex items-center justify-center gap-1.5 border bg-light-surface-lowest dark:bg-dark-surface-container-high border-light-outline-variant/60 text-light-on-surface"
                  onClick={startVoiceRecording}
                >
                  <span className="material-symbols-outlined text-[17px]">fiber_manual_record</span>
                  <span>Record Voice</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="flex-1 py-1.5 px-3 rounded-full text-label-sm font-label flex items-center justify-center gap-1.5 border bg-red-600 text-white border-red-600 record-pulse"
                  onClick={stopVoiceRecording}
                >
                  <span className="material-symbols-outlined text-[17px]">stop</span>
                  <span>Stop ({recordingSeconds}s)</span>
                </button>
              )}
            </div>

            {/* Live Audio Recording Player if recorded */}
            {draft.audioRecording && (
              <div className="mt-2 p-2 rounded bg-light-surface-lowest dark:bg-dark-surface-container-high flex flex-col gap-1 border border-light-outline-variant/40">
                <div className="flex items-center justify-between text-[11px] font-mono">
                  <span>VOICE NOTE ATTACHED</span>
                  <button type="button" onClick={deleteVoiceRecording} className="text-red-500 hover:underline">
                    Remove
                  </button>
                </div>
                <audio controls src={draft.audioRecording.dataUrl} className="w-full h-8" />
              </div>
            )}
          </div>

          {/* Drawer Tabs */}
          <div className="flex gap-gutter-lg border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60 pb-gutter-xs">
            <button
              type="button"
              className={`font-label text-label-md pb-gutter-xs transition-colors ${drawerTab === 'details'
                ? 'border-b-2 border-light-primary dark:border-dark-primary text-light-primary dark:text-dark-primary font-semibold'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              onClick={() => setDrawerTab('details')}
            >
              Details
            </button>
            <button
              type="button"
              className={`font-label text-label-md pb-gutter-xs flex items-center gap-gutter-xs transition-colors ${drawerTab === 'ai'
                ? 'border-b-2 border-light-primary dark:border-dark-primary text-light-primary dark:text-dark-primary font-semibold'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              onClick={() => setDrawerTab('ai')}
            >
              <span className="material-symbols-outlined text-title-md">auto_awesome</span>
              AI Studio
            </button>
          </div>

          {drawerTab === 'details' ? (
            <div className="flex flex-col gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  YOUR THOUGHTS
                </span>
                <textarea
                  className="rounded-lg border border-light-outline-variant/60 dark:border-dark-outline-variant/60 bg-light-surface-container-low dark:bg-dark-surface-container p-gutter-md text-body-md text-light-on-surface dark:text-dark-on-surface outline-none focus:border-light-primary"
                  rows={4}
                  placeholder="Capture the details before they disappear..."
                  value={draft.note}
                  onChange={(e) => setDraft({ ...draft, note: e.target.value })}
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  STAGE
                </span>
                <select
                  className="rounded-lg border border-light-outline-variant/60 dark:border-dark-outline-variant/60 bg-light-surface-container-low dark:bg-dark-surface-container p-gutter-md text-body-md text-light-on-surface dark:text-dark-on-surface outline-none focus:border-light-primary"
                  value={draft.status}
                  onChange={(e) => setDraft({ ...draft, status: e.target.value as Status })}
                >
                  <option value="seed">Seed</option>
                  <option value="sprouting">Sprouting</option>
                  <option value="scripted">Scripted</option>
                  <option value="posted">Posted</option>
                </select>
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    DATE
                  </span>
                  <input
                    type="date"
                    className="rounded-lg border border-light-outline-variant/60 dark:border-dark-outline-variant/60 bg-light-surface-container-low dark:bg-dark-surface-container p-2 text-body-md text-light-on-surface dark:text-dark-on-surface outline-none focus:border-light-primary"
                    value={draft.scheduledFor || ''}
                    onChange={(e) => setDraft({ ...draft, scheduledFor: e.target.value })}
                  />
                </label>

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    TIME
                  </span>
                  <input
                    type="time"
                    className="rounded-lg border border-light-outline-variant/60 dark:border-dark-outline-variant/60 bg-light-surface-container-low dark:bg-dark-surface-container p-2 text-body-md text-light-on-surface dark:text-dark-on-surface outline-none focus:border-light-primary font-mono"
                    value={draft.scheduledTime || '13:00'}
                    onChange={(e) => setDraft({ ...draft, scheduledTime: e.target.value })}
                  />
                </label>
              </div>

              {!isNew && (
                <div className="pt-gutter-md">
                  <button
                    type="button"
                    className="text-light-error dark:text-dark-error text-body-sm font-label"
                    onClick={() => onDelete(draft.id)}
                  >
                    Move to Trash
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-gutter-md">
              <button
                type="button"
                className="tap-feedback rounded-lg border border-light-outline-variant/60 dark:border-dark-outline-variant/60 p-gutter-md flex items-center gap-gutter-md bg-light-surface-container-low dark:bg-dark-surface-container text-left"
                onClick={() => {
                  setDraft({
                    ...draft,
                    hook: `The thing I wish I knew before trying ${draft.title.toLowerCase() || 'this'}.`,
                  })
                }}
              >
                <span className="material-symbols-outlined text-title-lg text-light-primary dark:text-dark-primary">
                  auto_awesome
                </span>
                <div className="flex flex-col">
                  <span className="font-title text-title-md">Find the hook</span>
                  <small className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Open strong in the first 2 seconds
                  </small>
                </div>
              </button>

              <button
                type="button"
                className="tap-feedback rounded-lg border border-light-outline-variant/60 dark:border-dark-outline-variant/60 p-gutter-md flex items-center gap-gutter-md bg-light-surface-container-low dark:bg-dark-surface-container text-left"
                onClick={generateScript}
              >
                <span className="material-symbols-outlined text-title-lg text-light-primary dark:text-dark-primary">
                  edit_note
                </span>
                <div className="flex flex-col">
                  <span className="font-title text-title-md">Draft a 30s script</span>
                  <small className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Hook, beats, and a natural CTA
                  </small>
                </div>
              </button>

              {draft.hook && (
                <div className="rounded-lg border border-light-outline-variant/60 dark:border-dark-outline-variant/60 p-gutter-md bg-light-surface-container-lowest dark:bg-dark-surface-container flex flex-col gap-gutter-xs">
                  <span className="font-mono text-mono-sm uppercase text-light-primary dark:text-dark-primary">
                    GENERATED HOOK
                  </span>
                  <p className="font-body text-body-md text-pretty">"{draft.hook}"</p>
                </div>
              )}

              {draft.script && (
                <div className="rounded-lg border border-light-outline-variant/60 dark:border-dark-outline-variant/60 p-gutter-md bg-light-surface-container-lowest dark:bg-dark-surface-container flex flex-col gap-gutter-xs">
                  <span className="font-mono text-mono-sm uppercase text-light-primary dark:text-dark-primary">
                    SCRIPT PREVIEW
                  </span>
                  <pre className="font-body text-body-sm whitespace-pre-wrap leading-relaxed">
                    {draft.script}
                  </pre>
                </div>
              )}
            </div>
          )}
        </div>
      </aside>
    </div>
  )
}
