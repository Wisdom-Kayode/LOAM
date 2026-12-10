import { loadScreen } from './lib/loadScreen'
import { Modal } from './components/Modal'
import { AssistantAvatar } from './components/AssistantAvatar'
import { ErrorBoundary } from './components/ErrorBoundary'
import { ScreenSkeleton } from './components/Skeleton'
import { AssistantSheet } from './components/AssistantSheet'
import { SplashScreen } from './SplashScreen'
import { useConnectivity } from './lib/connectivity'
import type { AssistantState } from './lib/feedback'
import { LoamLogo } from './components/LoamLogo'
import { ProfileNameForm } from './components/ProfileNameForm'
import { Icon } from './components/Icon'
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { profileDefault } from './data'
import { LandingPage } from './LandingPage'
import { StudioEntry } from './StudioEntry'
import { contactEmail } from './lib/publicConfig'
import { PasswordRecoveryScreen } from './screens/PasswordRecoveryScreen'
import { LegalScreen } from './screens/LegalScreen'
import { supabase } from './lib/supabase'
import type { ChatSession, Idea, Profile } from './types'

const IdeaDrawer = lazy(() => loadScreen(() => import('./components/IdeaDrawer')).then((module) => ({ default: module.IdeaDrawer })))
import { localDate,weekStart } from './lib/planning'
const CalendarScreen = lazy(() => loadScreen(() => import('./screens/CalendarScreen')).then((module) => ({ default: module.CalendarScreen })))
const ClaudeScreen = lazy(() => loadScreen(() => import('./screens/ClaudeScreen')).then((module) => ({ default: module.ClaudeScreen })))
import { IdeasScreen } from './screens/IdeasScreen'
const SettingsScreen = lazy(() => loadScreen(() => import('./screens/SettingsScreen')).then((module) => ({ default: module.SettingsScreen })))
const StreakScreen = lazy(() => loadScreen(() => import('./screens/StreakScreen')).then((module) => ({ default: module.StreakScreen })))
import { TodayScreen } from './screens/TodayScreen'
const TrashScreen = lazy(() => loadScreen(() => import('./screens/TrashScreen')).then((module) => ({ default: module.TrashScreen })))

const STORAGE_PREFIX = 'loam-v1'
const LEGACY_PREFIX = 'seedspace-v2.1'

function readStorage<T>(prefix: string, key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(prefix + ':' + key) ??
      (prefix === STORAGE_PREFIX ? localStorage.getItem(LEGACY_PREFIX + ':' + key) : null)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [recovering, setRecovering] = useState(false)
  const [loading, setLoading] = useState(Boolean(supabase))
  const [local, setLocal] = useState(() => readStorage(STORAGE_PREFIX, 'local-open', false))
  const [dark, setDark] = useState(() => readStorage(STORAGE_PREFIX, 'profile', profileDefault).dark)
  const [showOverview, setShowOverview] = useState(false)
  const [entryPreview, setEntryPreview] = useState(() => ['welcome', 'signup', 'login'].includes(new URLSearchParams(window.location.search).get('entry') ?? ''))
  const [startupError, setStartupError] = useState(false)

  useEffect(() => {
    document.getElementById('boot-splash')?.remove()
    let active = true
    const timeout = window.setTimeout(() => { if (active) { setLoading(false); setStartupError(true) } }, 12000)
    const finish = (next: Session | null) => { if (active) { clearTimeout(timeout); setSession(next); setLoading(false); setStartupError(false) } }
    const subscription = supabase?.auth.onAuthStateChange((event, next) => {
      if (event === 'PASSWORD_RECOVERY' || event === 'SIGNED_OUT') setRecovering(event === 'PASSWORD_RECOVERY')
      if (event === 'SIGNED_IN' && next) {
        setEntryPreview(false)
        const url = new URL(window.location.href); url.searchParams.delete('entry'); history.replaceState(null, '', url.pathname + url.search + url.hash)
      }
      finish(next)
    }).data.subscription
    if (supabase) void supabase.auth.getSession().then(({ data, error }) => {
      if (error) { if (active) { clearTimeout(timeout); setLoading(false); setStartupError(true) } }
      else finish(data.session)
    }).catch(() => { if (active) { clearTimeout(timeout); setLoading(false); setStartupError(true) } })
    else { clearTimeout(timeout); setLoading(false) }
    return () => { active = false; clearTimeout(timeout); subscription?.unsubscribe() }
  }, [])

  useEffect(() => {
    if ((session || local) && !entryPreview) return
    document.documentElement.classList.toggle('dark', dark)
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  }, [dark, local, session, entryPreview])

  const page = window.location.pathname.slice(import.meta.env.BASE_URL.length)
  if (contactEmail && (page === 'privacy' || page === 'terms')) return <LegalScreen dark={dark} page={page} contact={contactEmail} />
  if (loading) return <SplashScreen dark={dark} />
  if (startupError) return <main className="loam-entry"><h1>We could not open your account.</h1><p>Your saved drafts are still on this device. Check your connection, then try again.</p><button type="button" className="loam-primary-button" onClick={() => window.location.reload()}>Try again</button></main>
  if (session && recovering) return <PasswordRecoveryScreen dark={dark} onFinish={() => setRecovering(false)} />
  if ((session || local) && !entryPreview) {
    const prefix = session ? 'loam-account:' + session.user.id : STORAGE_PREFIX
    return <Workspace key={prefix} prefix={prefix} email={session?.user.email} accountName={session?.user.user_metadata.display_name} dark={dark}
      onDeleteAccount={session && supabase ? async () => {
        const client = supabase
        if (!client) return false
        const { error } = await client.functions.invoke('delete-account', { method: 'DELETE' })
        if (error) return false
        for (const key of ['profile', 'ideas', 'chat_sessions']) localStorage.removeItem(prefix + ':' + key)
        setLocal(false)
        localStorage.removeItem(STORAGE_PREFIX + ':local-open')
        setSession(null)
        await client.auth.signOut({ scope: 'local' })
        return true
      } : undefined}
      onExit={async () => {
        if (session) {
          const result = await supabase?.auth.signOut({ scope: 'local' })
          if (result?.error) return false
        }
        setLocal(false)
        localStorage.removeItem(STORAGE_PREFIX + ':local-open')
        setShowOverview(false)
        return true
      }} />
  }
  if (showOverview) {
    return <LandingPage dark={dark} onToggleTheme={() => setDark(!dark)} onOpenStudio={() => setShowOverview(false)} />
  }
  return <StudioEntry dark={dark} onToggleTheme={() => setDark(!dark)}
    onOverview={() => setShowOverview(true)} />
}

function Workspace({ prefix, email, accountName, dark, onExit, onDeleteAccount }: {
  prefix: string
  email?: string
  accountName?: unknown
  dark: boolean
  onExit: () => Promise<boolean>
  onDeleteAccount?: () => Promise<boolean>
}) {
  const [profile, setProfile] = useState<Profile>(() => {
    const stored = readStorage(prefix, 'profile', { ...profileDefault, dark })
    const clean = stored.name === 'Maya Lin' && stored.handle === '@mayalin.loam' ? { ...stored, name: '', handle: '' } : stored
    return { ...clean, name: typeof accountName === 'string' ? accountName.trim().slice(0, 60) : clean.name }
  })
  const [namePromptDismissed, setNamePromptDismissed] = useState(false)
  const saveName = async (name: string) => {
    if (email) {
      if (!supabase) throw new Error('Account unavailable')
      const { error } = await supabase.auth.updateUser({ data: { display_name: name } })
      if (error) throw error
    }
    setProfile((current) => ({ ...current, name }))
  }

  const [ideas, setIdeas] = useState<Idea[]>(() => {
    const cutoff = Date.now() - 14 * 86400000
    return readStorage<Idea[]>(prefix, 'ideas', []).filter((idea) =>
      !/^[1-8]$/.test(idea.id) && !(idea.isDeleted && idea.deletedAt && Date.parse(idea.deletedAt) < cutoff)
    )
  })
  const [chatSessions, setChatSessions] = useState<ChatSession[]>(() =>
    readStorage<ChatSession[]>(prefix, 'chat_sessions', []).filter((chat) => !/^session-[1-3]$/.test(chat.id))
  )

  const [activeTab, setActiveTab] = useState<'today' | 'ideas' | 'calendar' | 'streak' | 'claude'>(() => { const tab = window.location.hash.slice(1); return tab === 'ideas' || tab === 'calendar' || tab === 'streak' ? tab : 'today' })
  const online = useConnectivity()
  const [assistantOpen, setAssistantOpen] = useState(false)
  const [assistantVisited, setAssistantVisited] = useState(false)
  useEffect(() => { if (assistantOpen) setAssistantVisited(true) }, [assistantOpen])
  const [assistantState, setAssistantState] = useState<AssistantState>('greeting')
  const [pageVisible, setPageVisible] = useState(!document.hidden)
  const [keyboardOpen, setKeyboardOpen] = useState(false)
  useEffect(() => {
    const state = (event: Event) => setAssistantState((event as CustomEvent<AssistantState>).detail)
    const visibility = () => { setPageVisible(!document.hidden); document.documentElement.dataset.pageHidden = String(document.hidden) }
    const keyboard = () => setKeyboardOpen(Boolean(window.visualViewport && window.innerHeight - window.visualViewport.height > 150))
    window.addEventListener('loam-assistant-state', state)
    document.addEventListener('visibilitychange', visibility)
    window.visualViewport?.addEventListener('resize', keyboard)
    const greeting = setTimeout(() => setAssistantState('idle'), 1000)
    return () => { clearTimeout(greeting); window.removeEventListener('loam-assistant-state', state); document.removeEventListener('visibilitychange', visibility); window.visualViewport?.removeEventListener('resize', keyboard) }
  }, [])
  const [showSettings, setShowSettings] = useState(() => window.location.hash === '#settings')
  const [menuOpen, setMenuOpen] = useState(false)
  const [showTrash, setShowTrash] = useState(() => window.location.hash === '#trash')
  useEffect(() => { history.replaceState(null, '', window.location.pathname + window.location.search + '#' + (showSettings ? 'settings' : showTrash ? 'trash' : activeTab)) }, [activeTab, showSettings, showTrash])
  useEffect(() => {
    const restore = () => {
      const tab = window.location.hash.slice(1)
      setShowSettings(tab === 'settings'); setShowTrash(tab === 'trash')
      if (tab === 'today' || tab === 'ideas' || tab === 'calendar' || tab === 'streak') setActiveTab(tab)
    }
    window.addEventListener('hashchange', restore)
    return () => window.removeEventListener('hashchange', restore)
  }, [])
  const [selectedIdea, setSelectedIdea] = useState<Idea | null>(null)
  const [isNewIdea, setIsNewIdea] = useState(false)
  const [toastMessage, setToastMessage] = useState<string | null>(null)
  const [undoId, setUndoId] = useState<string | null>(null)
  const [storageError, setStorageError] = useState(false)
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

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
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const applyTheme = () => {
      const dark = profile.themeMode === 'system' ? media.matches : profile.themeMode ? profile.themeMode === 'dark' : profile.dark
      document.documentElement.classList.toggle('dark', dark)
      document.documentElement.dataset.theme = dark ? 'dark' : 'light'
      document.documentElement.dataset.accent = profile.accent
      if (profile.dark !== dark) setProfile((current) => ({ ...current, dark }))
    }
    applyTheme()
    media.addEventListener('change', applyTheme)
    return () => media.removeEventListener('change', applyTheme)
  }, [profile.dark, profile.themeMode, profile.accent])

  useEffect(() => {
    let failed = false
    for (const [key, value] of Object.entries({ ideas, profile, chat_sessions: chatSessions })) {
      try {
        localStorage.setItem(prefix + ':' + key, JSON.stringify(value))
      } catch {
        failed = true
      }
    }
    setStorageError(failed)
  }, [prefix, ideas, profile, chatSessions])

  useEffect(() => () => clearTimeout(toastTimer.current), [])

  const showToast = (msg: string) => {
    setUndoId(null)
    setToastMessage(msg)
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToastMessage(null), 6500)
  }

  const saveIdea = (updated: Idea) => {
    const previous = ideas.find((idea) => idea.id === updated.id)
    const saved = { ...updated, postedAt: updated.status === 'posted' ? previous?.status === 'posted' ? previous.postedAt || previous.scheduledFor || previous.createdAt : localDate() : undefined }
    const next = previous ? ideas.map((idea) => idea.id === saved.id ? saved : idea) : [saved, ...ideas]
    try { localStorage.setItem(prefix + ':ideas', JSON.stringify(next)) }
    catch { setStorageError(true); showToast('Could not save on this device. Keep your draft open and free some browser storage.'); return }
    setIdeas(next)
    setSelectedIdea(null)
    setIsNewIdea(false)
    try { localStorage.removeItem(prefix + ':editing-draft') } catch { /* saved idea is already persisted */ }
    showToast('Idea saved on this device')
  }

  const trashIdea = (id: string) => {
    setIdeas((prev) =>
      prev.map((i) => (i.id === id ? { ...i, isDeleted: true, deletedAt: new Date().toISOString() } : i))
    )
    showToast('Moved to Trash. You can restore it for 14 days.')
    setUndoId(id)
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
    const recovered = !initial ? readStorage<Idea | null>(prefix, 'editing-draft', null) : null
    if (recovered) { setSelectedIdea(recovered); setIsNewIdea(!ideas.some((item) => item.id === recovered.id)); return }
    setSelectedIdea({
      id: crypto.randomUUID(),
      title: initial?.title || '',
      note: initial?.note || '',
      status: initial?.status || 'seed',
      tags: initial?.tags || [],
      createdAt: localDate(),
      ...initial,
    })
    setIsNewIdea(true)
  }

  const aiName = profile.customAiName || 'AI helper'

  return (
    <div className="loam-studio">
      {/* Toast Notification */}
      {toastMessage && (
        <div role="status" className="loam-toast">
          <span>{toastMessage}</span>
          {undoId && <button type="button" className="loam-text-button" onClick={() => restoreIdea(undoId)}>Undo</button>}
        </div>
      )}

      {menuOpen && <Modal label="Studio navigation" className="loam-menu-dialog" onClose={() => setMenuOpen(false)}><aside className="loam-side-menu">
        <div className="loam-screen-header"><LoamLogo dark={profile.dark} className="loam-drawer-wordmark" /><button type="button" className="loam-icon-button" aria-label="Close menu" onClick={() => setMenuOpen(false)}><Icon name="close" /></button></div>
        {(['today', 'ideas', 'calendar', 'streak', 'claude'] as const).map((tab, index) => <button type="button" className="loam-inverse-button" key={tab} onClick={() => { if (tab === 'claude') setAssistantOpen(true); else setActiveTab(tab); setShowSettings(false); setShowTrash(false); setMenuOpen(false) }}>{['Home', 'Ideas', 'Calendar', 'Publishing rhythm', aiName][index]}</button>)}
        <button type="button" className="loam-inverse-button" onClick={() => { setShowSettings(true); setShowTrash(false); setMenuOpen(false) }}>Settings</button>
        {!email && <button type="button" className="loam-inverse-button" onClick={() => { void onExit() }}>Welcome &amp; sign in</button>}
        <button type="button" className="loam-menu-profile" onClick={() => { setShowSettings(true); setShowTrash(false); setMenuOpen(false) }}>
          <span className="loam-user-circle" aria-hidden="true">{Array.from(profile.name?.trim() || 'U')[0].toLocaleUpperCase()}</span>
          <span className="loam-menu-profile-copy"><strong>{profile.name || 'Your studio'}</strong><span>{email ? 'Account settings' : 'Local studio'}</span></span>
          <Icon name="arrow_forward" />
        </button>
      </aside></Modal>}
      {/* Main Screen Content */}
      <main className="loam-workspace">
        {!online && <p className="loam-connection-banner" role="status">You are offline. You can keep editing local drafts. AI needs an internet connection.</p>}
        <div className="loam-screen-header"><button type="button" className="loam-logo-menu" aria-label="Open navigation" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}><LoamLogo dark={profile.dark} mark className="loam-menu-mark" /></button><LoamLogo dark={profile.dark} className="loam-header-wordmark" /><button type="button" className="loam-icon-button" aria-label="Open Settings" onClick={() => setShowSettings(true)}><Icon name="tune" /></button></div>
        {storageError && <p className="loam-tile" role="alert">Browser storage is full or unavailable. Recent changes may be lost when you close this page.</p>}
        {!profile.name && !namePromptDismissed && <section className="loam-tile loam-name-prompt">
          <h2 className="text-title-md">Make this studio yours</h2>
          <ProfileNameForm name={profile.name} onSave={saveName} />
          <button type="button" className="loam-text-button" onClick={() => setNamePromptDismissed(true)}>Maybe later</button>
        </section>}
        <ErrorBoundary resetKey={showSettings ? 'settings' : showTrash ? 'trash' : activeTab}><Suspense fallback={<ScreenSkeleton variant={activeTab === 'calendar' ? 'calendar' : activeTab === 'streak' ? 'chart' : 'list'} />}>
        {showTrash ? (
          <TrashScreen
            trashedIdeas={trashedIdeas}
            onRestore={restoreIdea}
            onDeleteForever={permanentlyDeleteIdea}
            onClose={() => setShowTrash(false)}
          />
        ) : showSettings ? (
          <SettingsScreen
            email={email}
            onSaveName={saveName}
            onDeleteAccount={onDeleteAccount}
            profile={profile}
            setProfile={setProfile}
            onClose={() => setShowSettings(false)}
            onExitToLanding={async () => { if (!await onExit()) showToast('Could not sign out. Try again.') }}
          />
        ) : (
          <>
            {activeTab === 'today' && (
              <TodayScreen
                profile={profile}
                ideas={activeIdeas}
                onCapture={() => openNewIdeaModal()}
                onSelectIdea={setSelectedIdea}
                onOpenClaude={() => setAssistantOpen(true)}
                onOpenRhythm={() => setActiveTab('streak')}
                onOpenIdeas={() => setActiveTab('ideas')}
                onToggleIdeaStatus={(id, nextStatus) => {
                  setIdeas((all) => all.map((i) => (i.id === id ? { ...i, status: nextStatus, postedAt: nextStatus === 'posted' ? localDate() : undefined } : i)))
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
                      title: ideaOrNew.title,
                      note: ideaOrNew.note || '',
                      status: 'scripted',
                      tags: [],
                      createdAt: localDate(),
                      scheduledFor: date,
                      scheduledTime: ideaOrNew.time || undefined,
                    }
                    setIdeas((all) => [newIdea, ...all])
                  }
                  showToast(`Scheduled for ${date}`)
                }}
                onSwipeComplete={(id) => {
                  setIdeas((all) => all.map((i) => (i.id === id ? { ...i, status: 'posted', postedAt: i.status === 'posted' ? i.postedAt : localDate() } : i)))
                  showToast('Marked as Completed')
                }}
                onSwipeDelete={trashIdea}
              />
            )}

            {activeTab === 'streak' && (
              <StreakScreen
                onSetGoal={(weeklyGoal) => setProfile((current) => ({ ...current, weeklyGoal }))}
                profile={profile}
                ideas={activeIdeas}
                onToggleFreeze={() => {
                  const week = localDate(weekStart())
                  setProfile((current) => {
                    const frozen = current.frozenWeeks ?? []
                    if (frozen.includes(week)) return {
                      ...current, frozenWeeks: frozen.filter((date) => date !== week),
                      freezeCredits: Math.min(current.totalFreezes, current.freezeCredits + 1),
                    }
                    if (current.freezeCredits <= 0) return current
                    return { ...current, frozenWeeks: [...frozen, week], freezeCredits: current.freezeCredits - 1 }
                  })
                }}
              />
            )}


          </>
        )}
      </Suspense></ErrorBoundary>
      </main>

      {(assistantVisited || assistantOpen) && <AssistantSheet state={online ? assistantState : "offline"} animate={profile.assistantAnimations !== false && pageVisible} open={assistantOpen} onClose={() => setAssistantOpen(false)} name={aiName}>
        <ErrorBoundary><Suspense fallback={<ScreenSkeleton label="Opening your conversations" />}>
<ClaudeScreen
                onSignIn={() => { void onExit().then((left) => { if (left) setAssistantOpen(false) }) }}
                draftStorageKey={prefix + ":ai-composer"}
                contextIdea={selectedIdea ?? activeIdeas.find((idea) => idea.status !== "posted")}
                aiName={aiName}
                aiAvailable={Boolean(email)}
                sessions={chatSessions}
                ideas={activeIdeas}
                onSaveSessions={setChatSessions}
                onMoveToScripted={(hook, note) => {
                  setAssistantOpen(false)
                  setAssistantState('success')
                  openNewIdeaModal({
                    title: 'Untitled script',
                    hook,
                    script: note,
                    status: 'scripted',
                  })
                }}
              />
        </Suspense></ErrorBoundary>
      </AssistantSheet>}
      {!assistantOpen && !menuOpen && !selectedIdea && !keyboardOpen && <button type="button" className="loam-ai-float" data-state={online ? assistantState : 'offline'} data-animate={profile.assistantAnimations !== false && pageVisible} aria-label={`Open ${aiName}${!online ? ' (offline)' : ''}`} title={aiName} onClick={() => setAssistantOpen(true)}><AssistantAvatar state={online ? assistantState : "offline"} /></button>}

      <nav className="loam-navigation" aria-label="Primary">
        {([
          ['today', 'Today', 'today'],
          ['ideas', 'Idea bank', 'lightbulb'],
          ['calendar', 'Calendar', 'calendar_month'],
          ['streak', 'Streak', 'local_fire_department'],
        ] as const).map(([tab, label, icon]) => (
          <button key={tab} type="button" aria-label={label} title={label}
            aria-current={activeTab === tab && !showSettings && !showTrash ? 'page' : undefined}
            onClick={() => {
              setActiveTab(tab)
              setShowSettings(false)
              setShowTrash(false)
              window.scrollTo(0, 0)
            }}>
            <Icon name={icon} />
            <span className="loam-nav-label">{label}</span>
          </button>
        ))}
      </nav>

      {!showSettings && !menuOpen && !assistantOpen && !keyboardOpen && !selectedIdea && !isNewIdea && <button type="button" className="loam-quick-capture loam-primary-button" onClick={() => openNewIdeaModal()} aria-label="Capture a new idea"><Icon name="add" /> Capture</button>}
      {/* Idea Panel / Composer Drawer */}
      {(selectedIdea || isNewIdea) && (<ErrorBoundary><Suspense fallback={<ScreenSkeleton label="Opening your idea" variant="editor" />}>
        <IdeaDrawer
          idea={
            selectedIdea || {
              id: crypto.randomUUID(),
              title: '',
              note: '',
              status: 'seed',
              tags: [],
              createdAt: localDate(),
            }
          }
          isNew={isNewIdea}
          aiAvailable={Boolean(email)}
          onClose={() => {
            setSelectedIdea(null)
            setIsNewIdea(false)
          }}
          onSave={saveIdea}
          onDelete={trashIdea}
          relatedIdeas={activeIdeas}
          topics={profile.topics}
          draftStorageKey={prefix + ":editing-draft"}
        />
      </Suspense></ErrorBoundary>)}
    </div>
  )
}
