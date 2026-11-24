import { useEffect, useMemo, useState } from 'react'
import { defaultChatMessages, ideasDefault, profileDefault } from './data'
import type { AccentChoice, ChatMessage, Idea, Profile, Status } from './types'

const STORAGE_PREFIX = 'seedspace-v2'

function loadFromStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}:${key}`)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

export default function App() {
  const [profile, setProfile] = useState<Profile>(() => loadFromStorage('profile', profileDefault))
  const [ideas, setIdeas] = useState<Idea[]>(() => loadFromStorage('ideas', ideasDefault))
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(() =>
    loadFromStorage('chat', defaultChatMessages)
  )
  const [activeTab, setActiveTab] = useState<'today' | 'ideas' | 'calendar' | 'streak' | 'claude'>('today')
  const [showSettings, setShowSettings] = useState(false)
  const [selectedIdea, setSelectedIdea] = useState<Idea | null>(null)
  const [isNewIdea, setIsNewIdea] = useState(false)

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
    localStorage.setItem(`${STORAGE_PREFIX}:chat`, JSON.stringify(chatMessages))
  }, [chatMessages])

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
  }

  const deleteIdea = (id: string) => {
    setIdeas((prev) => prev.filter((i) => i.id !== id))
    setSelectedIdea(null)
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

  return (
    <div className="min-h-screen w-full paper-grain flex flex-col justify-between pb-28 max-w-md mx-auto relative shadow-sm bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface">
      {/* Shared Top Bar */}
      <header className="sticky top-0 z-30 bg-light-surface/85 dark:bg-dark-surface/85 backdrop-blur-md border-b border-light-outline-variant/50 dark:border-dark-outline-variant/50 px-page-margin py-gutter-md flex items-center justify-between">
        <button
          type="button"
          className="flex items-center gap-gutter-sm text-light-on-surface dark:text-dark-on-surface text-left"
          onClick={() => {
            setActiveTab('today')
            setShowSettings(false)
          }}
        >
          <svg
            className="w-6 h-6 text-light-primary dark:text-dark-primary leaf-sway"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.35"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M12 20V10" />
            <path d="M12 13C12 8.5 15.5 5 20 5C20 9.5 16.5 13 12 13Z" />
            <path d="M12 11C12 7.5 9 5 5 5C5 8.5 8 11 12 11Z" />
            <path d="M9 20H15" />
          </svg>
          <span className="font-headline text-headline-md tracking-tight">SeedSpace</span>
        </button>

        <button
          type="button"
          aria-label="Open studio settings"
          className={`tap-feedback inline-flex items-center justify-center w-10 h-10 rounded-full border border-light-outline-variant/60 dark:border-dark-outline-variant/60 transition-transform duration-state-change ease-state-change ${
            showSettings
              ? 'bg-light-primary/15 dark:bg-dark-primary/20 text-light-primary dark:text-dark-primary border-light-primary/40'
              : 'bg-light-surface-container-low/80 dark:bg-dark-surface-container-low/80 text-light-on-surface dark:text-dark-on-surface'
          }`}
          onClick={() => setShowSettings(!showSettings)}
        >
          <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
            tune
          </span>
        </button>
      </header>

      {/* Main Screen Content */}
      <main className="flex-1 px-page-margin pt-gutter-xl flex flex-col gap-gutter-lg">
        {showSettings ? (
          <SettingsScreen profile={profile} setProfile={setProfile} onClose={() => setShowSettings(false)} />
        ) : (
          <>
            {activeTab === 'today' && (
              <TodayScreen
                profile={profile}
                ideas={ideas}
                onSelectIdea={setSelectedIdea}
                onOpenClaude={() => setActiveTab('claude')}
                onOpenRhythm={() => setActiveTab('streak')}
                onToggleIdeaStatus={(id, nextStatus) => {
                  setIdeas((all) => all.map((i) => (i.id === id ? { ...i, status: nextStatus } : i)))
                }}
              />
            )}

            {activeTab === 'ideas' && (
              <IdeasScreen ideas={ideas} onSelectIdea={setSelectedIdea} onNewSeed={() => openNewIdeaModal()} />
            )}

            {activeTab === 'calendar' && (
              <CalendarScreen ideas={ideas} onSelectIdea={setSelectedIdea} />
            )}

            {activeTab === 'streak' && (
              <StreakScreen
                profile={profile}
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
                messages={chatMessages}
                onSendMessage={(text) => {
                  const userMsg: ChatMessage = {
                    id: crypto.randomUUID(),
                    sender: 'user',
                    text,
                    timestamp: 'Just now',
                  }
                  const claudeMsg: ChatMessage = {
                    id: crypto.randomUUID(),
                    sender: 'claude',
                    text: `Here is a custom studio beat and hook structured around: "${text}"`,
                    timestamp: 'Just now',
                    hook: `"Stop scrolling—here is the exact breakdown for ${text.toLowerCase()}."`,
                    shotList: [
                      '0:03 · Strong direct-to-camera hook',
                      '0:12 · Close-up demonstration of the key setup',
                      '0:24 · Concise action takeaway for creators',
                    ],
                    isDraft: true,
                  }
                  setChatMessages((prev) => [...prev, userMsg, claudeMsg])
                }}
                onMoveToScripted={(hook, note) => {
                  openNewIdeaModal({
                    title: 'Script from Claude',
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

      {/* Shared Bottom Navigation */}
      <nav
        aria-label="Primary studio navigation"
        className="fixed bottom-0 inset-x-0 z-30 bg-light-surface/90 dark:bg-dark-surface/90 backdrop-blur-md border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 px-gutter-sm py-gutter-sm max-w-md mx-auto"
      >
        <div className="grid grid-cols-5 items-center gap-gutter-xs">
          <button
            type="button"
            className={`flex flex-col items-center justify-center gap-gutter-xs py-gutter-xs rounded-lg transition-colors ${
              activeTab === 'today' && !showSettings
                ? 'bg-light-primary/10 dark:bg-dark-primary/15 text-light-primary dark:text-dark-primary font-semibold'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
            }`}
            onClick={() => {
              setActiveTab('today')
              setShowSettings(false)
            }}
          >
            <span
              className="material-symbols-outlined text-title-lg"
              style={activeTab === 'today' && !showSettings ? { fontVariationSettings: "'FILL' 1" } : undefined}
              aria-hidden="true"
            >
              today
            </span>
            <span className="font-label text-label-sm">Today</span>
          </button>

          <button
            type="button"
            className={`flex flex-col items-center justify-center gap-gutter-xs py-gutter-xs rounded-lg transition-colors ${
              activeTab === 'ideas' && !showSettings
                ? 'bg-light-primary/10 dark:bg-dark-primary/15 text-light-primary dark:text-dark-primary font-semibold'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
            }`}
            onClick={() => {
              setActiveTab('ideas')
              setShowSettings(false)
            }}
          >
            <span
              className="material-symbols-outlined text-title-lg"
              style={activeTab === 'ideas' && !showSettings ? { fontVariationSettings: "'FILL' 1" } : undefined}
              aria-hidden="true"
            >
              spa
            </span>
            <span className="font-label text-label-sm">Ideas</span>
          </button>

          <button
            type="button"
            className={`flex flex-col items-center justify-center gap-gutter-xs py-gutter-xs rounded-lg transition-colors ${
              activeTab === 'calendar' && !showSettings
                ? 'bg-light-primary/10 dark:bg-dark-primary/15 text-light-primary dark:text-dark-primary font-semibold'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
            }`}
            onClick={() => {
              setActiveTab('calendar')
              setShowSettings(false)
            }}
          >
            <span
              className="material-symbols-outlined text-title-lg"
              style={activeTab === 'calendar' && !showSettings ? { fontVariationSettings: "'FILL' 1" } : undefined}
              aria-hidden="true"
            >
              calendar_month
            </span>
            <span className="font-label text-label-sm">Calendar</span>
          </button>

          <button
            type="button"
            className={`flex flex-col items-center justify-center gap-gutter-xs py-gutter-xs rounded-lg transition-colors ${
              activeTab === 'streak' && !showSettings
                ? 'bg-light-primary/10 dark:bg-dark-primary/15 text-light-primary dark:text-dark-primary font-semibold'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
            }`}
            onClick={() => {
              setActiveTab('streak')
              setShowSettings(false)
            }}
          >
            <span
              className="material-symbols-outlined text-title-lg"
              style={activeTab === 'streak' && !showSettings ? { fontVariationSettings: "'FILL' 1" } : undefined}
              aria-hidden="true"
            >
              eco
            </span>
            <span className="font-label text-label-sm">Streak</span>
          </button>

          <button
            type="button"
            className={`flex flex-col items-center justify-center gap-gutter-xs py-gutter-xs rounded-lg transition-colors ${
              activeTab === 'claude' && !showSettings
                ? 'bg-light-primary/10 dark:bg-dark-primary/15 text-light-primary dark:text-dark-primary font-semibold'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
            }`}
            onClick={() => {
              setActiveTab('claude')
              setShowSettings(false)
            }}
          >
            <span
              className="material-symbols-outlined text-title-lg"
              style={activeTab === 'claude' && !showSettings ? { fontVariationSettings: "'FILL' 1" } : undefined}
              aria-hidden="true"
            >
              auto_awesome
            </span>
            <span className="font-label text-label-sm">Claude</span>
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
          onDelete={deleteIdea}
        />
      )}
    </div>
  )
}

/* =========================================================================
   1. TODAY SCREEN (Matches Stitch node_494178016390167968)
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
  const todayIdea = ideas.find((i) => i.id === '1') || ideas[0]
  const resurfacedSeed = ideas.find((i) => i.isResurfaced) || ideas[1]
  const isPostedToday = todayIdea?.status === 'posted'

  return (
    <>
      {/* Greeting & Almanac Date */}
      <section className="stagger-1 flex items-end justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
            FRI · NOV 20 · STUDIO LOG
          </span>
          <h1 className="font-headline text-display-lg-mobile text-light-on-surface dark:text-dark-on-surface text-balance">
            Morning, {profile.name.split(' ')[0]}
          </h1>
        </div>

        {/* Engraved Almanac Folio Crest */}
        <div
          className="relative w-12 h-12 flex items-center justify-center text-light-primary/70 dark:text-dark-primary/70 shrink-0"
          aria-hidden="true"
        >
          <svg className="w-12 h-12 seal-spin" viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="1">
            <circle cx="24" cy="24" r="21" strokeDasharray="2 3" />
            <circle cx="24" cy="24" r="16" strokeOpacity="0.45" />
          </svg>
          <span className="absolute font-mono text-mono-sm text-light-primary dark:text-dark-primary tabular-nums">
            {profile.streakDays}
          </span>
        </div>
      </section>

      {/* Streak & Weekly Rhythm Strip */}
      <section className="stagger-2 rounded-lg bg-light-surface-container-low/85 dark:bg-dark-surface-container-low/85 backdrop-blur-md border border-light-outline-variant/60 dark:border-dark-outline-variant/60 p-gutter-lg flex items-center justify-between gap-gutter-md sage-glow">
        <div className="flex items-center gap-gutter-md">
          <div className="w-11 h-11 rounded-full bg-light-primary/10 dark:bg-dark-primary/15 border border-light-primary/30 dark:border-dark-primary/30 flex items-center justify-center text-light-primary dark:text-dark-primary">
            <span className="font-mono text-mono-md font-semibold tabular-nums">{profile.streakDays}d</span>
          </div>
          <div className="flex flex-col">
            <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">Active rhythm</span>
            <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              2 of {profile.weeklyGoal} posts this week · {profile.freezeCredits} freezes
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenRhythm}
          className="tap-feedback font-label text-label-md text-light-primary dark:text-dark-primary px-gutter-sm py-gutter-xs rounded-full border border-light-primary/25 dark:border-dark-primary/25 transition-transform duration-state-change"
        >
          Rhythm
        </button>
      </section>

      {/* Today's Focus Card */}
      {todayIdea && (
        <article className="stagger-3 relative overflow-hidden rounded-lg bg-light-surface-container-lowest/95 dark:bg-dark-surface-container-low/95 backdrop-blur-md border border-light-outline-variant/70 dark:border-dark-outline-variant/70 p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
          {/* Subtle Engraved Botanical Watermark */}
          <svg
            className="absolute -right-4 -bottom-4 w-28 h-28 text-light-primary/5 dark:text-dark-primary/5 pointer-events-none"
            viewBox="0 0 64 64"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.2"
            aria-hidden="true"
          >
            <path d="M32 58V22" />
            <path d="M32 34C32 20 44 10 56 10C56 22 44 34 32 34Z" />
            <path d="M32 28C32 16 22 8 10 8C10 20 20 28 32 28Z" />
          </svg>

          <header className="flex items-start justify-between gap-gutter-sm">
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-mono text-mono-sm uppercase text-light-primary dark:text-dark-primary tabular-nums">
                WHAT TO POST TODAY
              </span>
              <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface text-balance">
                {todayIdea.title}
              </h2>
            </div>
            <span className="font-mono text-mono-sm uppercase px-gutter-sm py-gutter-xs rounded-sm border border-light-primary/30 dark:border-dark-primary/30 text-light-primary dark:text-dark-primary bg-light-primary/5 dark:bg-dark-primary/10 shrink-0 tabular-nums">
              {isPostedToday ? 'POSTED · 0:38' : 'SCRIPTED · 0:38'}
            </span>
          </header>

          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
            {todayIdea.note}
          </p>

          <div className="pt-gutter-md border-t border-light-outline-variant/50 dark:border-dark-outline-variant/50 flex items-center gap-gutter-sm">
            <button
              type="button"
              className="tap-feedback flex-1 inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-md rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary shadow-sm transition-transform duration-state-change ease-state-change"
              onClick={() => onToggleIdeaStatus(todayIdea.id, isPostedToday ? 'scripted' : 'posted')}
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                check
              </span>
              <span className="font-label text-label-lg">
                {isPostedToday ? 'Posted · Undo' : 'Mark as posted'}
              </span>
            </button>
            <button
              type="button"
              className="tap-feedback inline-flex items-center justify-center px-gutter-lg py-gutter-md rounded-full bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface transition-transform duration-state-change ease-state-change"
              onClick={onOpenClaude}
            >
              <span className="font-label text-label-lg">Polish</span>
            </button>
          </div>
        </article>
      )}

      {/* Gentle Nudge */}
      <section className="stagger-4 rounded-lg bg-light-surface-container/70 dark:bg-dark-surface-container/70 border border-light-outline-variant/60 dark:border-dark-outline-variant/60 p-gutter-lg flex items-start gap-gutter-md">
        <svg
          className="w-7 h-7 text-light-primary dark:text-dark-primary shrink-0 mt-gutter-xs leaf-sway"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.25"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M12 21c4.5-3 6.5-7 6.5-11.5C14 9.5 12 12 12 15.5" />
          <path d="M12 21c-4.5-3-6.5-7-6.5-11.5C10 9.5 12 12 12 15.5" />
          <path d="M12 21V9" />
          <circle cx="12" cy="5.5" r="1.5" />
        </svg>
        <div className="flex flex-col gap-gutter-xs">
          <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant">
            GENTLE NUDGE
          </span>
          <p className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface text-pretty">
            Window light peaks at 11:30 AM. A 20-minute film block is plenty—no need to over-polish the B-roll today.
          </p>
        </div>
      </section>

      {/* Resurfaced Seed */}
      {resurfacedSeed && (
        <article className="stagger-4 rounded-lg bg-light-surface-container-low/90 dark:bg-dark-surface-container/90 border border-light-outline-variant/60 dark:border-dark-outline-variant/60 p-gutter-lg flex flex-col gap-gutter-sm">
          <header className="flex items-center justify-between gap-gutter-sm">
            <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface text-balance">
              {resurfacedSeed.title}
            </span>
            <span className="font-mono text-mono-sm text-light-tertiary dark:text-dark-tertiary tabular-nums shrink-0">
              SEED · {resurfacedSeed.daysAgo || 18}d AGO
            </span>
          </header>
          <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
            {resurfacedSeed.note}
          </p>
          <footer className="pt-gutter-sm border-t border-light-outline-variant/50 dark:border-dark-outline-variant/50 flex items-center justify-between">
            <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              RESURFACED
            </span>
            <button
              type="button"
              className="font-label text-label-md text-light-primary dark:text-dark-primary font-semibold"
              onClick={() => onSelectIdea(resurfacedSeed)}
            >
              Sprout now
            </button>
          </footer>
        </article>
      )}
    </>
  )
}

/* =========================================================================
   2. IDEAS SCREEN (Matches Stitch node_15788415667593214502)
   ========================================================================= */
function IdeasScreen({
  ideas,
  onSelectIdea,
  onNewSeed,
}: {
  ideas: Idea[]
  onSelectIdea: (i: Idea) => void
  onNewSeed: () => void
}) {
  const [stageIdx, setStageIdx] = useState(0)
  const stages: Status[] = ['seed', 'sprouting', 'scripted', 'posted']
  const stageLabels = ['Seed', 'Sprout', 'Script', 'Post']

  const stageCounts = useMemo(() => {
    return stages.map((s) => ideas.filter((i) => i.status === s).length)
  }, [ideas])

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
        <button
          type="button"
          className="tap-feedback inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary shadow-sm transition-transform duration-state-change ease-state-change"
          onClick={onNewSeed}
        >
          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
            add
          </span>
          <span className="font-label text-label-md">New seed</span>
        </button>
      </section>

      {/* Stage Filter Pills with Sliding Indicator */}
      <div className="stagger-2">
        <div
          role="tablist"
          aria-label="Idea stages"
          className="relative grid grid-cols-4 p-gutter-xs rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/60"
        >
          <div
            className="absolute top-1 bottom-1 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container-high shadow-sm transition-transform duration-tab-slide ease-tab-slide"
            style={{
              width: 'calc(25% - 4px)',
              left: '2px',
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
              className={`relative z-10 py-gutter-xs px-gutter-xs rounded-full text-center transition-colors duration-tab-slide ${
                stageIdx === idx
                  ? 'text-light-primary dark:text-dark-primary font-semibold'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
              }`}
              onClick={() => setStageIdx(idx)}
            >
              <span className="font-label text-label-sm tabular-nums">
                {stageLabels[idx]} {stageCounts[idx]}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Kanban Columns (Horizontal Snap Scroll) */}
      <section className="stagger-2 flex gap-gutter-md overflow-x-auto no-scrollbar pb-gutter-md snap-x snap-mandatory scroll-smooth -mx-page-margin px-page-margin">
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
                  <div
                    key={idea.id}
                    role="button"
                    tabIndex={0}
                    className={`tap-feedback rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container p-gutter-md flex flex-col gap-gutter-sm shadow-sm transition-transform duration-state-change cursor-pointer ${
                      idea.isResurfaced
                        ? 'resurface-pulse border border-light-tertiary/40 dark:border-dark-tertiary/40'
                        : 'border border-light-outline-variant/60 dark:border-dark-outline-variant/60'
                    }`}
                    onClick={() => onSelectIdea(idea)}
                  >
                    <div className="flex items-center justify-between gap-gutter-xs">
                      <span
                        className={`font-mono text-mono-sm uppercase px-gutter-xs py-gutter-xs rounded-sm border ${
                          idea.isResurfaced
                            ? 'border-light-tertiary/30 dark:border-dark-tertiary/30 text-light-tertiary dark:text-dark-tertiary'
                            : 'border-light-outline-variant/40 text-light-primary dark:text-dark-primary'
                        }`}
                      >
                        {idea.tagCategory || (idea.isResurfaced ? `RESURFACE · ${idea.daysAgo || 18}D` : 'NOTE')}
                      </span>
                      <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                        {idea.duration || '0:30'}
                      </span>
                    </div>

                    <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                      {idea.title}
                    </h3>
                    <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty line-clamp-2">
                      {idea.note}
                    </p>
                  </div>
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
   3. CALENDAR SCREEN (Matches Stitch node_6145888976983710967)
   ========================================================================= */
function CalendarScreen({
  ideas,
  onSelectIdea,
}: {
  ideas: Idea[]
  onSelectIdea: (i: Idea) => void
}) {
  const daysHeader = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
  const emptyLead = Array.from({ length: 6 })
  const daysInMonth = Array.from({ length: 30 }, (_, i) => i + 1)

  const postedDays = [1, 3, 5, 8, 10, 13, 15, 17, 19]
  const plannedDays = [20, 22, 24, 27]
  const freezeDays = [12]

  return (
    <>
      {/* Month Header */}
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
            9 POSTED · 4 PLANNED
          </span>
          <h1 className="font-headline text-display-lg-mobile text-light-on-surface dark:text-dark-on-surface">
            November 2026
          </h1>
        </div>
        <div className="flex items-center gap-gutter-xs">
          <button
            type="button"
            aria-label="Previous month"
            className="tap-feedback w-9 h-9 rounded-full border border-light-outline-variant/70 dark:border-dark-outline-variant/70 flex items-center justify-center text-light-on-surface dark:text-dark-on-surface transition-transform duration-state-change"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              chevron_left
            </span>
          </button>
          <button
            type="button"
            aria-label="Next month"
            className="tap-feedback w-9 h-9 rounded-full border border-light-outline-variant/70 dark:border-dark-outline-variant/70 flex items-center justify-center text-light-on-surface dark:text-dark-on-surface transition-transform duration-state-change"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              chevron_right
            </span>
          </button>
        </div>
      </section>

      {/* Almanac Calendar Grid */}
      <section className="stagger-2 rounded-lg bg-light-surface-container-lowest/90 dark:bg-dark-surface-container-low/90 backdrop-blur-md border border-light-outline-variant/70 dark:border-dark-outline-variant/70 p-gutter-md flex flex-col gap-gutter-sm">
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
            const isToday = day === 20
            const isPosted = postedDays.includes(day)
            const isPlanned = plannedDays.includes(day)
            const isFreeze = freezeDays.includes(day)

            return (
              <div
                key={day}
                className={`flex flex-col items-center py-gutter-xs ${
                  isToday
                    ? 'rounded-md bg-light-primary/10 dark:bg-dark-primary/15 border border-light-primary/40 dark:border-dark-primary/40 sage-glow'
                    : ''
                }`}
              >
                <span
                  className={`font-mono text-mono-sm tabular-nums ${
                    isToday
                      ? 'font-semibold text-light-primary dark:text-dark-primary'
                      : isFreeze
                      ? 'text-light-tertiary dark:text-dark-tertiary'
                      : 'text-light-on-surface dark:text-dark-on-surface'
                  }`}
                >
                  {day}
                </span>

                {isPosted && <span className="w-1.5 h-1.5 rounded-full bg-light-primary dark:bg-dark-primary mt-gutter-xs" />}
                {isPlanned && (
                  <span className="w-1.5 h-1.5 rounded-full border border-light-primary dark:border-dark-primary mt-gutter-xs" />
                )}
                {isFreeze && <span className="w-1.5 h-1.5 rounded-full bg-light-tertiary dark:bg-dark-tertiary mt-gutter-xs" />}
              </div>
            )
          })}
        </div>

        {/* Legend */}
        <div className="pt-gutter-sm border-t border-light-outline-variant/50 dark:border-dark-outline-variant/50 flex items-center justify-between text-light-on-surface-variant dark:text-dark-on-surface-variant text-body-sm">
          <div className="flex items-center gap-gutter-xs">
            <span className="w-2 h-2 rounded-full bg-light-primary dark:bg-dark-primary" />
            <span className="font-mono text-mono-sm">Posted</span>
          </div>
          <div className="flex items-center gap-gutter-xs">
            <span className="w-2 h-2 rounded-full border border-light-primary dark:border-dark-primary" />
            <span className="font-mono text-mono-sm">Planned</span>
          </div>
          <div className="flex items-center gap-gutter-xs">
            <span className="w-2 h-2 rounded-full bg-light-tertiary dark:bg-dark-tertiary" />
            <span className="font-mono text-mono-sm">Freeze</span>
          </div>
        </div>
      </section>

      {/* Upcoming & Selected Ledger */}
      <section className="flex flex-col gap-gutter-sm">
        <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant">
          SCHEDULE LEDGER
        </span>

        <article
          role="button"
          tabIndex={0}
          className="tap-feedback rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant/60 dark:border-dark-outline-variant/60 p-gutter-md flex items-center justify-between gap-gutter-md cursor-pointer"
          onClick={() => onSelectIdea(ideas[0])}
        >
          <div className="flex flex-col gap-gutter-xs">
            <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary tabular-nums">
              TODAY · 1:00 PM
            </span>
            <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
              Morning light setup
            </h2>
          </div>
          <span className="font-mono text-mono-sm uppercase px-gutter-sm py-gutter-xs rounded-sm border border-light-primary/30 dark:border-dark-primary/30 text-light-primary dark:text-dark-primary">
            SCRIPTED
          </span>
        </article>

        <article
          role="button"
          tabIndex={0}
          className="tap-feedback rounded-md bg-light-surface-container-low/80 dark:bg-dark-surface-container/80 border border-light-outline-variant/60 dark:border-dark-outline-variant/60 p-gutter-md flex items-center justify-between gap-gutter-md cursor-pointer"
          onClick={() => onSelectIdea(ideas[4] || ideas[0])}
        >
          <div className="flex flex-col gap-gutter-xs">
            <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              SUN NOV 22 · 4:00 PM
            </span>
            <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
              Notebook flip-through
            </h2>
          </div>
          <span className="font-mono text-mono-sm uppercase px-gutter-sm py-gutter-xs rounded-sm border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant">
            SPROUTING
          </span>
        </article>
      </section>
    </>
  )
}

/* =========================================================================
   4. STREAK SCREEN (Matches Stitch node_4006118426255902988)
   ========================================================================= */
function StreakScreen({
  profile,
  onToggleFreeze,
}: {
  profile: Profile
  onToggleFreeze: () => void
}) {
  const [freezeUsed, setFreezeUsed] = useState(false)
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
          FLEXIBLE RHYTHM · {profile.weeklyGoal} / WEEK
        </span>
        <h1 className="font-headline text-display-lg-mobile text-light-on-surface dark:text-dark-on-surface">
          Studio Rhythm
        </h1>
      </section>

      {/* Hero Botanical Streak Ring */}
      <section className="stagger-1 rounded-lg bg-light-surface-container-lowest/90 dark:bg-dark-surface-container-low/90 backdrop-blur-md border border-light-outline-variant/70 dark:border-dark-outline-variant/70 p-gutter-xl flex flex-col items-center text-center gap-gutter-md sage-glow">
        <div className="relative w-36 h-36 flex items-center justify-center">
          <svg className="w-36 h-36 -rotate-90" viewBox="0 0 120 120" aria-hidden="true">
            <circle
              cx="60"
              cy="60"
              r="52"
              fill="none"
              className="stroke-light-outline-variant/40 dark:stroke-dark-outline-variant/40"
              strokeWidth="3.5"
            />
            <circle
              cx="60"
              cy="60"
              r="46"
              fill="none"
              className="stroke-light-outline-variant/30 dark:stroke-dark-outline-variant/30"
              strokeWidth="1"
              strokeDasharray="2 4"
            />
            <circle
              cx="60"
              cy="60"
              r="52"
              fill="none"
              className="stroke-light-primary dark:stroke-dark-primary ring-draw"
              strokeWidth="4"
              strokeDasharray="326.7"
              strokeDashoffset="78"
              strokeLinecap="round"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <svg
              className="w-5 h-5 text-light-primary dark:text-dark-primary mb-gutter-xs"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.3"
              aria-hidden="true"
            >
              <path d="M12 20V10" />
              <path d="M12 13C12 9 15 6 19 6C19 10 16 13 12 13Z" />
              <path d="M12 11C12 8 9 6 5 6C5 9 8 11 12 11Z" />
            </svg>
            <span className="font-mono text-mono-lg text-light-on-surface dark:text-dark-on-surface tabular-nums">
              {profile.streakDays}
            </span>
            <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant">
              DAYS
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-gutter-xs">
          <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
            Rooted & steady
          </h2>
          <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-prose text-pretty">
            Rest days are built into your 3-post rhythm—missed days never reset your progress.
          </p>
        </div>
      </section>

      {/* This Week's Ledger */}
      <section className="stagger-2 rounded-lg bg-light-surface-container-low/85 dark:bg-dark-surface-container/85 border border-light-outline-variant/60 dark:border-dark-outline-variant/60 p-gutter-lg flex flex-col gap-gutter-md">
        <header className="flex items-center justify-between">
          <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant">
            THIS WEEK
          </span>
          <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary tabular-nums">
            2 / {profile.weeklyGoal} POSTED
          </span>
        </header>

        <div className="grid grid-cols-7 gap-gutter-xs text-center">
          {weekDays.map((d, i) => (
            <div key={i} className="flex flex-col items-center gap-gutter-xs">
              <span
                className={`font-mono text-mono-sm ${
                  d.state === 'today'
                    ? 'text-light-primary dark:text-dark-primary font-semibold'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                {d.label}
              </span>

              {d.state === 'check' && (
                <span className="w-8 h-8 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary flex items-center justify-center">
                  <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                    check
                  </span>
                </span>
              )}

              {d.state === 'empty' && (
                <span className="w-8 h-8 rounded-full border border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex items-center justify-center font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  —
                </span>
              )}

              {d.state === 'today' && (
                <span className="w-8 h-8 rounded-full border-2 border-light-primary dark:border-dark-primary bg-light-primary/10 dark:bg-dark-primary/15 flex items-center justify-center font-mono text-mono-sm text-light-primary dark:text-dark-primary">
                  ·
                </span>
              )}

              {d.state === 'dashed' && (
                <span className="w-8 h-8 rounded-full border border-dashed border-light-primary/60 dark:border-dark-primary/60 flex items-center justify-center font-mono text-mono-sm text-light-primary dark:text-dark-primary">
                  ·
                </span>
              )}
            </div>
          ))}
        </div>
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
          Pause your posting rhythm for a busy shoot or rest day without breaking your 14-day streak.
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
   5. CLAUDE SCREEN (Matches Stitch node_14444060313627766997)
   ========================================================================= */
function ClaudeScreen({
  messages,
  onSendMessage,
  onMoveToScripted,
}: {
  messages: ChatMessage[]
  onSendMessage: (text: string) => void
  onMoveToScripted: (hook: string, note: string) => void
}) {
  const [inputText, setInputText] = useState('')
  const promptChips = ['Expand a seed', 'Draft 30s hook', 'Trend pulse']

  const handleSend = () => {
    if (!inputText.trim()) return
    onSendMessage(inputText.trim())
    setInputText('')
  }

  return (
    <>
      {/* Assistant Header */}
      <section className="flex items-center justify-between border-b border-light-outline-variant/50 dark:border-dark-outline-variant/50 pb-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <span className="font-mono text-mono-sm uppercase text-light-primary dark:text-dark-primary">
            CLAUDE · STUDIO HELPER
          </span>
          <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Script & Research
          </h1>
        </div>
        <span className="inline-flex items-center gap-gutter-xs font-mono text-mono-sm px-gutter-sm py-gutter-xs rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/60 text-light-on-surface-variant dark:text-dark-on-surface-variant">
          <span className="w-2 h-2 rounded-full bg-light-primary dark:bg-dark-primary orb-breathe" />
          READY
        </span>
      </section>

      {/* Quick Prompt Chips */}
      <div className="flex flex-wrap gap-gutter-xs">
        {promptChips.map((chip) => (
          <button
            key={chip}
            type="button"
            className="tap-feedback px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/70 dark:border-dark-outline-variant/70 font-label text-label-sm text-light-on-surface dark:text-dark-on-surface transition-transform duration-state-change"
            onClick={() => onSendMessage(chip)}
          >
            <span>{chip}</span>
          </button>
        ))}
      </div>

      {/* Chat Thread */}
      <div className="flex flex-col gap-gutter-md flex-1">
        {messages.map((msg) =>
          msg.sender === 'user' ? (
            <div
              key={msg.id}
              className="self-end max-w-xs rounded-lg rounded-br-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary px-gutter-md py-gutter-md"
            >
              <p className="font-body text-body-md text-pretty">{msg.text}</p>
            </div>
          ) : (
            <article
              key={msg.id}
              className="rounded-lg bg-light-surface-container-lowest/95 dark:bg-dark-surface-container-low/95 backdrop-blur-md border border-light-outline-variant/70 dark:border-dark-outline-variant/70 p-gutter-lg flex flex-col gap-gutter-md shadow-sm"
            >
              <header className="flex items-center justify-between">
                <span className="font-mono text-mono-sm uppercase text-light-primary dark:text-dark-primary">
                  CLAUDE · DRAFT
                </span>
                <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  {msg.timestamp}
                </span>
              </header>

              <div className="flex flex-col gap-gutter-sm">
                {msg.hook && (
                  <div>
                    <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      HOOK (0:00–0:04)
                    </span>
                    <p className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface text-pretty">
                      {msg.hook}
                    </p>
                  </div>
                )}

                {msg.shotList && (
                  <div className="pt-gutter-sm border-t border-light-outline-variant/40 dark:border-dark-outline-variant/40 flex flex-col gap-gutter-xs">
                    <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      SHOT LIST
                    </span>
                    {msg.shotList.map((shot, idx) => (
                      <p
                        key={idx}
                        className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums"
                      >
                        {shot}
                      </p>
                    ))}
                  </div>
                )}
              </div>

              <footer className="pt-gutter-sm border-t border-light-outline-variant/50 dark:border-dark-outline-variant/50 flex items-center justify-between gap-gutter-sm">
                <button
                  type="button"
                  className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant"
                  onClick={() => {
                    if (navigator.clipboard) {
                      navigator.clipboard.writeText(`${msg.hook}\n\n${msg.shotList?.join('\n')}`)
                    }
                  }}
                >
                  Copy script
                </button>
                <button
                  type="button"
                  className="tap-feedback px-gutter-md py-gutter-xs rounded-full bg-light-primary/10 dark:bg-dark-primary/15 border border-light-primary/30 dark:border-dark-primary/30 font-label text-label-md text-light-primary dark:text-dark-primary transition-transform duration-state-change"
                  onClick={() => onMoveToScripted(msg.hook || '', msg.text)}
                >
                  Move to Scripted
                </button>
              </footer>
            </article>
          )
        )}

        {/* Shimmer Suggestion Preview */}
        <div className="rounded-md shimmer-sheen border border-light-outline-variant/50 dark:border-dark-outline-variant/50 p-gutter-md flex items-center gap-gutter-sm">
          <span className="material-symbols-outlined text-title-md text-light-primary dark:text-dark-primary" aria-hidden="true">
            auto_awesome
          </span>
          <span className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
            Drafting alternate opening hooks and quiet lighting beats...
          </span>
        </div>
      </div>

      {/* Composer Bar */}
      <div className="rounded-full bg-light-surface-container-lowest/95 dark:bg-dark-surface-container-low/95 backdrop-blur-md border border-light-outline-variant/70 dark:border-dark-outline-variant/70 px-gutter-md py-gutter-sm flex items-center gap-gutter-sm">
        <input
          type="text"
          aria-label="Ask Claude"
          placeholder="Ask Claude to expand, script, or research..."
          className="flex-1 bg-transparent border-0 p-0 font-body text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant focus:ring-0 outline-none"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleSend()}
        />
        <button
          type="button"
          aria-label="Send message"
          className="tap-feedback w-9 h-9 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary flex items-center justify-center shrink-0"
          onClick={handleSend}
        >
          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
            arrow_upward
          </span>
        </button>
      </div>
    </>
  )
}

/* =========================================================================
   6. SETTINGS SCREEN (Matches Stitch node_13385785131572159551)
   ========================================================================= */
function SettingsScreen({
  profile,
  setProfile,
  onClose,
}: {
  profile: Profile
  setProfile: React.Dispatch<React.SetStateAction<Profile>>
  onClose: () => void
}) {
  const accents: { id: AccentChoice; label: string; swatchClass: string }[] = [
    { id: 'sage', label: 'Sage', swatchClass: 'bg-accent-sage' },
    { id: 'terracotta', label: 'Clay', swatchClass: 'bg-accent-terracotta' },
    { id: 'slate', label: 'Slate', swatchClass: 'bg-accent-slate' },
    { id: 'ochre', label: 'Ochre', swatchClass: 'bg-accent-ochre' },
  ]

  return (
    <>
      {/* Page Header */}
      <section className="flex items-center justify-between">
        <div className="flex flex-col gap-gutter-xs">
          <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant">
            PRIVATE STUDIO
          </span>
          <h1 className="font-headline text-display-lg-mobile text-light-on-surface dark:text-dark-on-surface">Settings</h1>
        </div>
        <button
          type="button"
          className="tap-feedback px-gutter-md py-gutter-xs rounded-full border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md text-light-on-surface dark:text-dark-on-surface"
          onClick={onClose}
        >
          Done
        </button>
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
            className={`py-gutter-sm rounded-full flex items-center justify-center gap-gutter-xs transition-colors ${
              !profile.dark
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
            className={`py-gutter-sm rounded-full flex items-center justify-center gap-gutter-xs transition-colors ${
              profile.dark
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
              className={`tap-feedback flex flex-col items-center gap-gutter-xs p-gutter-sm rounded-md transition-transform duration-state-change ${
                profile.accent === acc.id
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

      {/* Studio Preferences */}
      <section className="rounded-lg bg-light-surface-container-lowest/90 dark:bg-dark-surface-container-low/90 border border-light-outline-variant/70 dark:border-dark-outline-variant/70 divide-y divide-light-outline-variant/50 dark:divide-dark-outline-variant/50">
        <div className="p-gutter-lg flex items-center justify-between gap-gutter-md">
          <div className="flex flex-col">
            <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
              Gentle morning nudge
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              Daily quiet reminder at 9:30 AM
            </span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={profile.morningNudge}
            className={`w-11 h-6 rounded-full p-1 flex items-center transition-colors duration-state-change ${
              profile.morningNudge
                ? 'bg-light-primary dark:bg-dark-primary justify-end'
                : 'bg-light-surface-container-highest dark:bg-dark-surface-container-highest justify-start'
            }`}
            onClick={() => setProfile((p) => ({ ...p, morningNudge: !p.morningNudge }))}
          >
            <span className="w-4 h-4 rounded-full bg-light-on-primary dark:bg-dark-on-primary" />
          </button>
        </div>

        <div className="p-gutter-lg flex items-center justify-between gap-gutter-md">
          <div className="flex flex-col">
            <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
              Resurface old seeds
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              Bring back untouched notes after 14 days
            </span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={profile.resurfaceSeeds}
            className={`w-11 h-6 rounded-full p-1 flex items-center transition-colors duration-state-change ${
              profile.resurfaceSeeds
                ? 'bg-light-primary dark:bg-dark-primary justify-end'
                : 'bg-light-surface-container-highest dark:bg-dark-surface-container-highest justify-start'
            }`}
            onClick={() => setProfile((p) => ({ ...p, resurfaceSeeds: !p.resurfaceSeeds }))}
          >
            <span className="w-4 h-4 rounded-full bg-light-on-primary dark:bg-dark-on-primary" />
          </button>
        </div>
      </section>
    </>
  )
}

/* =========================================================================
   7. IDEA DRAWER / COMPOSER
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

  const generateScript = () => {
    const script = `HOOK\n${
      draft.hook || `Stop scrolling—this is for anyone wanting to ${draft.title.toLowerCase()}.`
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

          {/* Drawer Tabs */}
          <div className="flex gap-gutter-lg border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60 pb-gutter-xs">
            <button
              type="button"
              className={`font-label text-label-md pb-gutter-xs transition-colors ${
                drawerTab === 'details'
                  ? 'border-b-2 border-light-primary dark:border-dark-primary text-light-primary dark:text-dark-primary font-semibold'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
              }`}
              onClick={() => setDrawerTab('details')}
            >
              Details
            </button>
            <button
              type="button"
              className={`font-label text-label-md pb-gutter-xs flex items-center gap-gutter-xs transition-colors ${
                drawerTab === 'ai'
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

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  SCHEDULE DATE
                </span>
                <input
                  type="date"
                  className="rounded-lg border border-light-outline-variant/60 dark:border-dark-outline-variant/60 bg-light-surface-container-low dark:bg-dark-surface-container p-gutter-md text-body-md text-light-on-surface dark:text-dark-on-surface outline-none focus:border-light-primary"
                  value={draft.scheduledFor || ''}
                  onChange={(e) => setDraft({ ...draft, scheduledFor: e.target.value })}
                />
              </label>

              {!isNew && (
                <div className="pt-gutter-md">
                  <button
                    type="button"
                    className="text-light-error dark:text-dark-error text-body-sm font-label"
                    onClick={() => onDelete(draft.id)}
                  >
                    Delete idea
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
