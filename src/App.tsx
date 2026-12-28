import { AccountDialog } from './components/AccountDialog'
import { NavigationDrawer } from './components/NavigationDrawer'
import { recordIdeaWork } from './lib/monthlyRhythm'
import { withSchedule, reminderDateTime, remindersFor, useReminderClock, scheduleZoneLabel } from './lib/reminders'
import { ReminderControls, disconnectPush, PushRegistrationContext, usePushRegistration } from './components/ReminderControls'
import { useAccountSync } from './lib/accountSync'
import { Bell } from 'lucide-react'
import { InstallLoam } from './components/InstallLoam'
import { StudioTour } from './components/StudioTour'
import { canRestoreHomeScreenSession, clearHomeScreenSession, prepareHomeScreenSession, restoreHomeScreenSession } from './lib/homeScreenSession'
import { clearPasswordRecovery, hasPasswordRecovery } from './lib/passwordRecovery'
import { loadScreen, retryableLazy } from './lib/loadScreen'
import { Modal } from './components/Modal'
import { AssistantAvatar } from './components/AssistantAvatar'
import { ErrorBoundary } from './components/ErrorBoundary'
import { ScreenSkeleton } from './components/Skeleton'
import { AssistantSheet } from './components/AssistantSheet'
import { writeVerified, saveIdeasWithDraft, reportFailure } from './lib/recovery'
import { finishLaunch } from './SplashScreen'
import { useConnectivity } from './lib/connectivity'
import type { AssistantState } from './lib/feedback'
import { LoamLogo } from './components/LoamLogo'
import { Icon } from './components/Icon'
import { Suspense, useCallback, useLayoutEffect, useEffect, useMemo, useRef, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { profileDefault } from './data'
import { LandingPage } from './LandingPage'
import { StudioEntry } from './StudioEntry'
import { contactEmail } from './lib/publicConfig'
import { PasswordRecoveryScreen } from './screens/PasswordRecoveryScreen'
import { LegalScreen } from './screens/LegalScreen'
import { supabase } from './lib/supabase'
import type { ChatSession, Idea, Profile } from './types'

// Capture must be available as soon as Today is interactive, even offline.
import { IdeaDrawer } from './components/IdeaDrawer'
import { localDate,weekStart } from './lib/planning'
const CalendarScreen = retryableLazy(async () => ({ default: (await loadScreen(() => import('./screens/CalendarScreen'))).CalendarScreen }))
const ClaudeScreen = retryableLazy(async () => ({ default: (await loadScreen(() => import('./screens/ClaudeScreen'))).ClaudeScreen }))
import { IdeasScreen } from './screens/IdeasScreen'
const SettingsScreen = retryableLazy(async () => ({ default: (await loadScreen(() => import('./screens/SettingsScreen'))).SettingsScreen }))
const StreakScreen = retryableLazy(async () => ({ default: (await loadScreen(() => import('./screens/StreakScreen'))).StreakScreen }))
import { useTodayRotation } from './lib/useTodayRotation'
import { TodayScreen } from './screens/TodayScreen'
const TrashScreen = retryableLazy(async () => ({ default: (await loadScreen(() => import('./screens/TrashScreen'))).TrashScreen }))

function applyDocumentTheme(dark: boolean) {
  const theme = dark ? 'dark' : 'light'
  document.documentElement.classList.toggle('dark', dark)
  document.documentElement.dataset.theme = theme
  // Samsung uses the advertised pair to recognize a site with its own dark palette.
  const supportedSchemes = /SamsungBrowser\//.test(navigator.userAgent) ? 'light dark' : 'only ' + theme
  document.querySelector('meta[name="color-scheme"]')?.setAttribute('content', supportedSchemes)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#111b25' : '#f4f7ff')
}

const STORAGE_PREFIX = 'loam-v1'
const LEGACY_PREFIX = 'seedspace-v2.1'

function readStorage<T>(prefix: string, key: string, fallback: T, blocked?: Set<string>): T {
  try {
    const raw = localStorage.getItem(prefix + ':' + key) ??
      (prefix === STORAGE_PREFIX ? localStorage.getItem(LEGACY_PREFIX + ':' + key) : null)
    if (raw === null) return fallback
    const value = JSON.parse(raw)
    if (value === null || (fallback !== null && typeof value !== typeof fallback) || Array.isArray(value) !== Array.isArray(fallback) ||
        (Array.isArray(value) && value.some(item => !item || typeof item.id !== 'string' ||
          (key === 'chat_sessions' && !Array.isArray(item.messages))))) throw new TypeError()
    return value as T
  } catch (error) {
    blocked?.add(key)
    reportFailure('storage-read', error)
    return fallback
  }
}

const WORKSPACE_OWNER_KEY = 'loam-v1:last-workspace-owner'

function cachedWorkspaceOwner(): string | null {
  try {
    const url = new URL(window.location.href)
    if (['entry', 'code', 'token_hash', 'error', 'error_code'].some(key => url.searchParams.has(key)) ||
        /access_token=|error=/.test(url.hash) || !supabase) return null
    const project = new URL(import.meta.env.VITE_SUPABASE_URL).hostname.split('.')[0]
    const persisted = JSON.parse(localStorage.getItem('sb-' + project + '-auth-token') ?? 'null')
    const owner = persisted?.user?.id ?? localStorage.getItem(WORKSPACE_OWNER_KEY)
    if (typeof owner !== 'string' || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(owner)) return null
    // This identity only selects a device cache. Cloud operations need a live session.
    const prefix = 'loam-account:' + owner + ':'
    return ['profile', 'ideas', 'chat_sessions', 'editing-draft'].some(key => localStorage.getItem(prefix + key) !== null) ? owner : null
  } catch {
    return null
  }
}

function rememberWorkspaceOwner(owner?: string) {
  try {
    if (owner) localStorage.setItem(WORKSPACE_OWNER_KEY, owner)
    else localStorage.removeItem(WORKSPACE_OWNER_KEY)
  } catch { /* Browser storage may be unavailable. */ }
}

export default function App() {
  const online = useConnectivity()
  const [offlineOwner, setOfflineOwner] = useState(cachedWorkspaceOwner)
  const [session, setSession] = useState<Session | null>(null)
  const [recovering, setRecovering] = useState(false)
  const [loading, setLoading] = useState(Boolean(supabase))
  const [local, setLocal] = useState(() => readStorage(STORAGE_PREFIX, 'local-open', false))
  const [dark, setDark] = useState(() => document.documentElement.dataset.theme === 'dark')
  const [showOverview, setShowOverview] = useState(false)
  const [entryPreview, setEntryPreview] = useState(() => ['welcome', 'signup', 'login'].includes(new URLSearchParams(window.location.search).get('entry') ?? ''))
  const [startupError, setStartupError] = useState(() => !navigator.onLine)

  useEffect(() => {
    const client = supabase
    if (!client) return
    let active = true
    let restored = false
    let reading = false
    let startedOffline = false
    let attempt = 0
    const tryHomeScreen = canRestoreHomeScreenSession() && !entryPreview

    const unavailable = () => {
      if (!active || restored) return
      setLoading(false)
      setStartupError(true)
    }
    // A late session can still replace the recovery page or unlock cloud sync.
    const deadline = window.setTimeout(unavailable, tryHomeScreen ? 8500 : 2200)
    let timer: number | undefined
    const finish = (next: Session | null) => {
      if (!active) return
      restored = true
      window.clearInterval(timer)
      window.clearTimeout(deadline)
      if (next) {
        rememberWorkspaceOwner(next.user.id)
        setOfflineOwner(null)
        if (hasPasswordRecovery(next.user.id)) setRecovering(true)
      }
      setSession(next)
      setLoading(false)
      setStartupError(!next && !navigator.onLine)
    }
    const subscription = client.auth.onAuthStateChange((event, next) => {
      if (!active || (event === 'INITIAL_SESSION' && !next)) return
      if (event === 'SIGNED_OUT') {
        rememberWorkspaceOwner()
        setOfflineOwner(null)
        setRecovering(false)
      }
      if (event === 'PASSWORD_RECOVERY') setRecovering(true)
      if (event === 'SIGNED_IN' && next) {
        setEntryPreview(false)
        const url = new URL(window.location.href)
        url.searchParams.delete('entry')
        history.replaceState(null, '', url.pathname + url.search + url.hash)
      }
      finish(next)
    }).data.subscription

    const restore = async () => {
      if (!active || restored || (reading && !(startedOffline && navigator.onLine))) return
      startedOffline = !navigator.onLine
      if (startedOffline) unavailable()
      const current = ++attempt
      reading = true
      try {
        const { data, error } = await client.auth.getSession()
        if (!active || restored || current !== attempt) return
        if (error) throw error
        const next = data.session ?? (tryHomeScreen ? await restoreHomeScreenSession() : null)
        if (active && !restored && current === attempt) {
          if (next || navigator.onLine) finish(next)
          else unavailable()
        }
      } catch (error) {
        if (current !== attempt) return
        if (active && !restored) reportFailure('session-start', error)
        unavailable()
      } finally {
        if (current === attempt) reading = false
      }
    }
    const online = () => { void restore() }
    if (!restored) timer = window.setInterval(() => { if (!document.hidden) online() }, tryHomeScreen ? 3000 : 8000)
    window.addEventListener('online', online)
    window.addEventListener('offline', unavailable)
    window.addEventListener('focus', online)
    window.addEventListener('pageshow', online)
    document.addEventListener('visibilitychange', online)
    online()
    return () => {
      active = false
      window.clearTimeout(deadline)
      window.clearInterval(timer)
      window.removeEventListener('online', online)
      window.removeEventListener('offline', unavailable)
      window.removeEventListener('focus', online)
      window.removeEventListener('pageshow', online)
      document.removeEventListener('visibilitychange', online)
      subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (!session || recovering) return
    const prepare = () => { void prepareHomeScreenSession(session) }
    prepare()
    window.addEventListener('online', prepare)
    window.addEventListener('focus', prepare)
    const timer = window.setInterval(() => {
      if (!document.hidden) prepare()
    }, 5 * 60000)
    return () => { window.removeEventListener('online', prepare); window.removeEventListener('focus', prepare); window.clearInterval(timer) }
  }, [session, recovering])

  useLayoutEffect(() => {
    if ((session || offlineOwner || local) && !entryPreview) return
    applyDocumentTheme(dark)
  }, [dark, local, session, entryPreview, offlineOwner])

  const page = window.location.pathname.slice(import.meta.env.BASE_URL.length)
  const legal = !!contactEmail && (page === 'privacy' || page === 'terms')
  useLayoutEffect(() => {
    if (!loading || legal || offlineOwner || (local && !entryPreview)) finishLaunch()
  }, [loading, legal, offlineOwner, local, entryPreview])
  if (contactEmail && (page === 'privacy' || page === 'terms')) return <LegalScreen dark={dark} page={page} contact={contactEmail} />
  const localWorkspace = !entryPreview && (offlineOwner || local)
  if (loading && !localWorkspace) return null
  if (startupError && !localWorkspace && !entryPreview) return <main className="loam-entry">
    <section className="loam-tile loam-start-recovery" role="status">
      <h1>{online ? 'LOAM is having trouble connecting' : 'You’re offline'}</h1>
      <p>{online ? 'LOAM will keep trying to connect. You can also try again now.' : 'Connect to the internet to open this account on this device. LOAM will retry when you’re back online.'}</p>
      <button type="button" className="loam-primary-button" onClick={() => window.location.reload()}>Try again</button>
      {online && canRestoreHomeScreenSession() && <a href="?entry=login">Sign in another way</a>}
    </section>
  </main>
  if (session && recovering) return <PasswordRecoveryScreen dark={dark} onFinish={() => {
    clearPasswordRecovery()
    setRecovering(false)
  }} />
  if ((session || offlineOwner || local) && !entryPreview) {
    const owner = session?.user.id ?? offlineOwner
    const prefix = owner ? 'loam-account:' + owner : STORAGE_PREFIX
    const user = session?.user
    const firstSignIn = !!user && Math.abs(Date.parse(user.last_sign_in_at ?? '') -
      Date.parse(user.email_confirmed_at || user.created_at)) < 60000
    return <Workspace firstSignIn={firstSignIn} key={prefix} prefix={prefix} offlineAccount={Boolean(offlineOwner && !session)} email={session?.user.email} accountName={user?.user_metadata?.display_name || user?.user_metadata?.full_name || user?.user_metadata?.name} dark={dark}
      onDeleteAccount={session && supabase ? async () => {
        const client = supabase
        if (!client) return false
        const { error } = await client.functions.invoke('delete-account', { method: 'DELETE' })
        if (error) return false
        await clearHomeScreenSession()
        rememberWorkspaceOwner()
        for (const key of Object.keys(localStorage)) if (key.startsWith(prefix + ':')) localStorage.removeItem(key)
        setLocal(false)
        localStorage.removeItem(STORAGE_PREFIX + ':local-open')
        setSession(null)
        await client.auth.signOut({ scope: 'local' })
        return true
      } : undefined}
      onExit={async (switchAccount = false) => {
        if (offlineOwner && !session) {
          const url = new URL(window.location.href)
          url.searchParams.set('entry', 'login')
          history.replaceState(null, '', url.pathname + url.search + url.hash)
          setEntryPreview(true)
          setStartupError(false)
          setLoading(false)
          return true
        }
        if (session) {
          await clearHomeScreenSession()
          const result = await supabase?.auth.signOut({ scope: 'local' })
          if (result?.error) return false
          rememberWorkspaceOwner()
        }
        if (switchAccount) {
          const url = new URL(window.location.href)
          url.searchParams.set('entry', 'login')
          url.hash = ''
          history.replaceState(null, '', url.pathname + url.search)
          setEntryPreview(true)
        }
        setLocal(false)
        localStorage.removeItem(STORAGE_PREFIX + ':local-open')
        setShowOverview(false)
        return true
      }} />
  }
  const toggleEntryTheme = () => {
    setDark(!dark)
    try { localStorage.setItem('loam-launch-theme', dark ? 'light' : 'dark') } catch { /* The current theme is still active. */ }
  }
  if (showOverview) {
    return <LandingPage dark={dark} onToggleTheme={toggleEntryTheme} onOpenStudio={() => setShowOverview(false)} />
  }
  const hasLocalIdeas = !session && readStorage<Idea[]>(STORAGE_PREFIX, 'ideas', []).some(item => !/^[1-8]$/.test(item.id))
  return <StudioEntry onResumeLocal={offlineOwner || hasLocalIdeas ? () => {
    if (offlineOwner) {
      const url = new URL(window.location.href)
      url.searchParams.delete('entry')
      history.replaceState(null, '', url.pathname + url.search + url.hash)
    } else {
      writeVerified(STORAGE_PREFIX + ':local-open', 'true')
      history.replaceState(null, '', window.location.pathname)
      setLocal(true)
    }
    setEntryPreview(false)
  } : undefined} dark={dark} onToggleTheme={toggleEntryTheme}
    onOverview={() => setShowOverview(true)} />
}

function Workspace({ firstSignIn, prefix, offlineAccount, email, accountName, dark, onExit, onDeleteAccount }: {
  firstSignIn: boolean
  prefix: string
  offlineAccount: boolean
  email?: string
  accountName?: unknown
  dark: boolean
  onExit: (switchAccount?: boolean) => Promise<boolean>
  onDeleteAccount?: () => Promise<boolean>
}) {
  const blocked = useRef(new Set<string>())
  const [profile, setProfile] = useState<Profile>(() => {
    const stored = readStorage(prefix, 'profile', { ...profileDefault, dark }, blocked.current)
    const clean = stored.name === 'Maya Lin' && stored.handle === '@mayalin.loam' ? { ...stored, name: '', handle: '' } : stored
    const weeklyGoal = Number.isInteger(clean.weeklyGoal) && clean.weeklyGoal >= 1 && clean.weeklyGoal <= 99
      ? clean.weeklyGoal : profileDefault.weeklyGoal
    return { ...profileDefault, ...clean, weeklyGoal,
      goalHistory: clean.goalHistory ?? { [localDate(weekStart())]: weeklyGoal },
      name: typeof accountName === 'string' ? accountName.trim().slice(0, 60) : clean.name }
  })
  const saveName = async (name: string) => {
    if (email) {
      if (!supabase) throw new Error('Account unavailable')
      const { error } = await supabase.auth.updateUser({ data: { display_name: name } })
      if (error) throw error
    }
    if (blocked.current.has('profile')) throw new Error('Profile unavailable')
    if (!email) writeVerified(prefix + ':profile', JSON.stringify({ ...profile, name }))
    setProfile((current) => ({ ...current, name }))
  }

  const [ideas, setIdeas] = useState<Idea[]>(() => {
    const cutoff = Date.now() - 14 * 86400000
    return readStorage<Idea[]>(prefix, 'ideas', [], blocked.current).filter((idea) =>
      !/^[1-8]$/.test(idea.id) && !(idea.isDeleted && idea.deletedAt && Date.parse(idea.deletedAt) < cutoff)
    )
  })
  const [chatSessions, setChatSessions] = useState<ChatSession[]>(() =>
    readStorage<ChatSession[]>(prefix, 'chat_sessions', [], blocked.current).filter((chat) => !/^session-[1-3]$/.test(chat.id))
  )

  const [activeTab, setActiveTab] = useState<'today' | 'ideas' | 'calendar' | 'streak' | 'claude'>(() => { const tab = window.location.hash.slice(1); return tab === 'ideas' || tab === 'calendar' || tab === 'streak' ? tab : 'today' })
  const browserOnline = useConnectivity()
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
    visibility()
    return () => { window.removeEventListener('loam-assistant-state', state); document.removeEventListener('visibilitychange', visibility); window.visualViewport?.removeEventListener('resize', keyboard) }
  }, [])
  useEffect(() => {
    const delay = { greeting: 1100, responding: 1200, success: 1350, error: 3200,
      listening: 0, thinking: 0, idle: 0, offline: 0 }[assistantState]
    if (!delay) return
    const timer = setTimeout(() => setAssistantState(assistantState === 'responding' ? 'success' : 'idle'), delay)
    return () => clearTimeout(timer)
  }, [assistantState])
  const [showSettings, setShowSettings] = useState(() => window.location.hash === '#settings')
  const [menuOpen, setMenuOpen] = useState(false)
  const [accountDialog, setAccountDialog] = useState<'actions' | 'delete' | null>(null)
  const signingOut = useRef(false)
  const [showTrash, setShowTrash] = useState(() => window.location.hash === '#trash')
  useEffect(() => { history.replaceState(null, '', window.location.pathname + window.location.search + '#' + (showSettings ? 'settings' : showTrash ? 'trash' : activeTab)) }, [activeTab, showSettings, showTrash])
  useEffect(() => {
    const restore = () => {
      const tab = window.location.hash.slice(1)
      setShowSettings(tab === 'settings'); setShowTrash(tab === 'trash')
      if (tab === 'today' || tab === 'ideas' || tab === 'calendar' || tab === 'streak') setActiveTab(tab)
    }
    const notification = (event:MessageEvent) => {
      if (event.data === 'loam-open-calendar') window.location.hash = 'calendar'
    }
    navigator.serviceWorker?.addEventListener('message',notification)
    window.addEventListener('hashchange', restore)
    return () => {
      navigator.serviceWorker?.removeEventListener('message',notification)
      window.removeEventListener('hashchange', restore)
    }
  }, [])
  const [selectedIdea, setSelectedIdea] = useState<Idea | null>(null)
  const [isNewIdea, setIsNewIdea] = useState(false)
  const [toastMessage, setToastMessage] = useState<string | null>(null)
  const [undoId, setUndoId] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  useEffect(() => { setSaveError(null) }, [selectedIdea?.id])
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

  const rotation = useTodayRotation(activeIdeas, profile.resurfaceSeeds !== false)
  const [remindersOpen, setRemindersOpen] = useState(false)
  const now = useReminderClock()
  const reminders = useMemo(() => activeIdeas.flatMap(remindersFor).sort((a,b) => a.at - b.at), [activeIdeas])
  const due = reminders.some(alert => alert.at <= now)
  const pushRegistration = usePushRegistration(prefix, email)
  const [offerAlerts, setOfferAlerts] = useState(false)
  const closeNotificationOffer = useCallback(() => {
    setOfferAlerts(false)
    try { localStorage.setItem('loam-alert-offer:' + prefix, '1') } catch { /* storage unavailable */ }
  }, [prefix])
  function offerNotifications() {
    if (!email) return
    try { if (!localStorage.getItem('loam-alert-offer:' + prefix)) setOfferAlerts(true) }
    catch { setOfferAlerts(true) }
  }
  const trashedIdeas = useMemo(() => {
    return ideas.filter((i) => i.isDeleted)
  }, [ideas])

  const [resolvedDark,setResolvedDark] = useState(() => profile.themeMode === 'system'
    ? matchMedia('(prefers-color-scheme: dark)').matches : profile.themeMode ? profile.themeMode === 'dark' : profile.dark)
  // Apply before revealing the workspace and seed the next launch.
  useLayoutEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const applyTheme = () => {
      const dark = profile.themeMode === 'system' ? media.matches : profile.themeMode ? profile.themeMode === 'dark' : profile.dark
      applyDocumentTheme(dark)
      try { localStorage.setItem('loam-launch-theme', profile.themeMode ?? (profile.dark ? 'dark' : 'light')) } catch { /* The current theme is still active. */ }
      document.documentElement.dataset.accent = profile.accent
      setResolvedDark(dark)
    }
    applyTheme()
    if (profile.themeMode !== 'system') return
    const resume = () => { if (!document.hidden) applyTheme() }
    media.addEventListener('change', applyTheme)
    window.addEventListener('pageshow', applyTheme)
    document.addEventListener('visibilitychange', resume)
    return () => {
      media.removeEventListener('change', applyTheme)
      window.removeEventListener('pageshow', applyTheme)
      document.removeEventListener('visibilitychange', resume)
    }
  }, [profile.dark, profile.themeMode, profile.accent])

  // A suspended tab can resume before it receives another window's storage event.
  // Never write its unchanged idea list back during a profile or chat update.
  const persisted = useRef<{prefix:string, values:Record<string,unknown>}>({prefix, values:{}})
  useEffect(() => {
    if (persisted.current.prefix !== prefix) persisted.current = {prefix, values:{}}
    let failed = false
    for (const [key, value] of Object.entries({ ideas, profile, chat_sessions: chatSessions })) {
      try {
        if (blocked.current.has(key)) { failed = true; continue }
        if (persisted.current.values[key] === value) continue
        writeVerified(prefix + ':' + key, JSON.stringify(value))
        persisted.current.values[key] = value
      } catch {
        failed = true
      }
    }
    if (!failed) window.dispatchEvent(new Event('loam-workspace-change'))
    setStorageError(failed)
    if (failed) { setToastMessage(null); reportFailure('workspace-write') }
  }, [prefix, ideas, profile, chatSessions])

  useEffect(() => () => clearTimeout(toastTimer.current), [])

  const showToast = (msg: string) => {
    setUndoId(null)
    setToastMessage(msg)
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToastMessage(null), msg.startsWith('Moved to Trash') ? 6500 : 2600)
  }

  const saveIdea = (updated: Idea, draftKey: string) => {
    const previous = ideas.find((idea) => idea.id === updated.id)
    const rescheduled = updated.scheduledFor !== previous?.scheduledFor || updated.scheduledTime !== previous?.scheduledTime || updated.scheduleZone !== previous?.scheduleZone
    if (rescheduled) updated = withSchedule(updated, updated.scheduledFor, updated.scheduledTime)
    const saved = recordIdeaWork({ ...updated, postedAt: previous?.postedAt ?? (updated.status === 'posted' ? localDate() : undefined) }, previous)
    const next = previous ? ideas.map((idea) => idea.id === saved.id ? saved : idea) : [saved, ...ideas]
    try {
      if (blocked.current.has('ideas')) throw new Error('Ideas unavailable')
      saveIdeasWithDraft(prefix + ':ideas', JSON.stringify(next), draftKey, updated.id)
    }
    catch (error) {
      reportFailure('idea-save', error)
      setStorageError(true)
      setAssistantState('error')
      setSaveError(error instanceof DOMException && error.name === 'QuotaExceededError'
        ? 'Device storage is full. Download a copy of this draft before freeing space and trying again.'
        : 'Could not save on this device. Download a copy of this draft or try saving again.')
      return
    }
    if (rescheduled && saved.scheduledFor && saved.status !== 'posted') offerNotifications()
    setIdeas(next)
    setSelectedIdea(null)
    setIsNewIdea(false)
    try {
      const key = prefix + ':editing-draft'
      if (JSON.parse(localStorage.getItem(key) ?? 'null')?.id === updated.id) localStorage.removeItem(key)
      localStorage.removeItem(key + ':' + updated.id)
    } catch { /* The saved idea was verified separately. */ }
    setAssistantState('success')
    showToast(rescheduled && saved.scheduledFor && saved.status !== 'posted' && email
      ? 'Schedule saved here. Push reminders start once it syncs.'
      : 'Idea saved on this device')
  }

  const trashIdea = (id: string, draft?: Idea) => {
    const next = ideas.map(item => item.id === id
      ? { ...(draft ?? item), isDeleted: true, deletedAt: new Date().toISOString() }
      : item)
    try {
      if (blocked.current.has('ideas')) throw new Error('Ideas unavailable')
      writeVerified(prefix + ':ideas', JSON.stringify(next))
    }
    catch { setStorageError(true); setAssistantState('error'); setSaveError('Could not move to Trash. Check device storage.'); return }
    setIdeas(next)
    if (selectedIdea?.id === id) {
      setSelectedIdea(null)
      setIsNewIdea(false)
    }
    try {
      const key = prefix + ':editing-draft'
      if (JSON.parse(localStorage.getItem(key) ?? 'null')?.id === id && draft) localStorage.removeItem(key)
    } catch { /* Keep any unreadable draft for recovery. */ }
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
    showToast('Removed from this view')
  }

  const togglePinIdea = (id: string) => {
    setIdeas((prev) =>
      prev.map((i) => (i.id === id ? { ...i, isPinned: !i.isPinned } : i))
    )
    const target = ideas.find((i) => i.id === id)
    showToast(target?.isPinned ? 'Idea unpinned' : 'Prioritized to top')
  }

  const [voiceTarget, setVoiceTarget] = useState<string>()
  const openNewIdeaModal = (initial?: Partial<Idea>, voice = false) => {
    const recovered = !initial ? readStorage<Idea | null>(prefix, 'editing-draft', null) : null
    const id = recovered?.id ?? crypto.randomUUID()
    setVoiceTarget(voice ? id : undefined)
    if (recovered) { setSelectedIdea(recovered); setIsNewIdea(!ideas.some((item) => item.id === recovered.id)); return }
    setSelectedIdea({
      id,
      title: initial?.title || '',
      note: initial?.note || '',
      status: initial?.status || 'seed',
      tags: initial?.tags || [],
      createdAt: localDate(),
      ...initial,
    })
    setIsNewIdea(true)
  }

  // Refresh local calendar dates even when the studio stays open across midnight.
  const [, refreshDate] = useState(() => localDate())
  useEffect(() => {
    let timer: number
    const tick = () => {
      window.clearTimeout(timer)
      const now = new Date()
      refreshDate(localDate(now))
      timer = window.setTimeout(tick, new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime() + 50)
    }
    tick()
    document.addEventListener('visibilitychange', tick)
    window.addEventListener('focus', tick)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', tick)
      window.removeEventListener('focus', tick)
    }
  }, [])
  const updatePreferences: React.Dispatch<React.SetStateAction<Profile>> = action => {
    const week = localDate(weekStart())
    setProfile(previous => {
      const next = typeof action === 'function' ? action(previous) : action
      return next.weeklyGoal === previous.weeklyGoal ? next : {
        ...next, monthlyGoalLocks: { ...previous.monthlyGoalLocks, [week]: previous.monthlyGoalLocks?.[week] ?? previous.weeklyGoal },
        goalHistory: { ...previous.goalHistory, [week]: next.weeklyGoal },
      }
    })
  }
  const tourKey = prefix + ':tour'
  const [tour, setTour] = useState<number | null>(() => {
    try {
      const saved = localStorage.getItem(tourKey)
      const freshProfile = !localStorage.getItem(prefix + ':profile')
      return saved === 'pending' || (!saved && firstSignIn && freshProfile) ? 0 : null
    } catch { return firstSignIn ? 0 : null }
  })
  const [replay, setReplay] = useState(false)
  useEffect(() => {
    const registration = (event: Event) => {
      if ('loam-account:' + (event as CustomEvent<string>).detail !== prefix) return
      try { if (['completed', 'skipped'].includes(localStorage.getItem(tourKey) ?? '')) return } catch { /* session only */ }
      setTour(0)
    }
    window.addEventListener('loam-registration', registration)
    return () => window.removeEventListener('loam-registration', registration)
  }, [prefix, tourKey])
  useEffect(() => {
    if (tour === null) return
    // Warm the rhythm screen before the tour needs its live targets.
    if (tour === 0 && navigator.onLine) {
      void import('./screens/StreakScreen').catch(() => {})
    }
    setShowSettings(false)
    setShowTrash(false)
    setActiveTab(tour === 6 ? 'streak' : 'today')
    window.scrollTo(0,0)
  }, [tour])
  function exitTour(finished: boolean) {
    try { localStorage.setItem(tourKey, finished ? 'completed' : 'skipped') } catch { setStorageError(true) }
    window.dispatchEvent(new Event('loam-workspace-change'))
    setTour(null)
    setActiveTab('today')
    setShowSettings(replay)
    setReplay(false)
    window.scrollTo(0,0)
  }
  const aiName = profile.customAiName || 'AI helper'

  const sync = useAccountSync(prefix, data => {
    setIdeas(data.ideas)
    setProfile({...profileDefault,...data.profile})
    setChatSessions(data.chat_sessions)
    if (data.tour && data.tour !== 'pending') setTour(null)
  }, Boolean(selectedIdea || (assistantOpen && assistantState === 'thinking') || replay), storageError || blocked.current.size > 0, offlineAccount)
  const online = browserOnline || (sync.enabled && sync.state==='synced')
  const [copied, setCopied] = useState(false)
  const [confirmImport, setConfirmImport] = useState(false)
  const localIdeas = useMemo(() => email ? readStorage<Idea[]>(STORAGE_PREFIX,'ideas',[]).filter(i=>!/^[1-8]$/.test(i.id)) : [], [email])
  const localChats = useMemo(() => email ? readStorage<ChatSession[]>(STORAGE_PREFIX,'chat_sessions',[]).filter(c=>!/^session-[1-3]$/.test(c.id)) : [], [email])
  const newIdeas = localIdeas.filter(i=>!ideas.some(current=>current.id===i.id))
  const newChats = localChats.filter(c=>!chatSessions.some(current=>current.id===c.id))
  async function signOut(switchAccount = false) {
    if (signingOut.current) return
    signingOut.current = true
    try {
      if (sync.enabled && !await sync.retry() && !window.confirm('Sync is incomplete. Sign out anyway? Recent changes may only be available in this browser.')) return
      await disconnectPush()
      try {
        localStorage.removeItem('loam-alert-offer:' + prefix)
        localStorage.removeItem(prefix + ':push-confirmed')
      } catch { /* Storage unavailable */ }
      if (!await onExit(switchAccount)) throw Error('Sign-out failed')
    } finally {
      signingOut.current = false
    }
  }
  if (sync.enabled && !sync.ready) return <main className="loam-workspace-loading" role="status"><span aria-hidden="true" className="loam-skeleton loam-skeleton-text" /><p>Opening your workspace…</p></main>

  return (
    <PushRegistrationContext value={pushRegistration}>
    <div className="loam-studio" data-update-safe={!selectedIdea && (!sync.enabled || sync.state === 'synced')}>
      {/* Toast Notification */}
      {toastMessage && (
        <div key={toastMessage} role="status" className="loam-toast">
          <span>{toastMessage}</span>
          {undoId && <button type="button" className="loam-text-button" onClick={() => restoreIdea(undoId)}>Undo</button>}
        </div>
      )}

      <NavigationDrawer preview={tour === 8} open={menuOpen} onClose={() => setMenuOpen(false)}>
        <div className="loam-screen-header"><LoamLogo dark={resolvedDark} className="loam-drawer-wordmark" /><button type="button" className="loam-icon-button" aria-label="Close menu" onClick={() => setMenuOpen(false)}><Icon name="close" /></button></div>
        {([
          ['today', 'Home', 'today'], ['ideas', 'Ideas', 'lightbulb'],
          ['calendar', 'Calendar', 'calendar_month'], ['streak', 'Publishing rhythm', 'rhythm'],
          ['claude', aiName, 'auto_awesome'],
        ] as const).map(([tab, label, icon]) => <button type="button" key={tab}
          className="loam-inverse-button" aria-current={!showSettings && !showTrash && tab === activeTab ? 'page' : undefined}
          onClick={() => {
            setMenuOpen(false)
            if (tab === 'claude') { setAssistantOpen(true); return }
            setActiveTab(tab)
            setShowSettings(false)
            setShowTrash(false)
            window.scrollTo(0, 0)
          }}><Icon name={icon} />{label}</button>)}
        <button type="button" aria-label="Open Settings" aria-current={showSettings ? 'page' : undefined} className="loam-inverse-button" onClick={() => { setShowSettings(true); setShowTrash(false); setMenuOpen(false) }}><Icon name="settings" />Settings</button>
        {!email && (!offlineAccount || online) && <button type="button" className="loam-inverse-button" onClick={() => { void onExit() }}><Icon name="public" />Welcome &amp; sign in</button>}
        <button type="button" className="loam-menu-profile" aria-haspopup={email ? "dialog" : undefined} onClick={() => {
          setMenuOpen(false)
          if (email) setAccountDialog('actions')
          else { setShowSettings(true); setShowTrash(false) }
        }}>
          <span className="loam-user-circle" aria-hidden="true">{Array.from(profile.name?.trim() || 'U')[0].toLocaleUpperCase()}</span>
          <span className="loam-menu-profile-copy"><strong>{profile.name || 'Your studio'}</strong><span>{email ? 'Account actions' : 'Local studio'}</span></span>
          <Icon name="arrow_forward" />
        </button>
      </NavigationDrawer>
      {email && accountDialog && <AccountDialog key={accountDialog} mode={accountDialog} name={profile.name}
        onClose={() => setAccountDialog(null)} onSignOut={signOut} onSwitchAccount={() => signOut(true)} onDelete={onDeleteAccount}
        onConfirmDelete={() => setAccountDialog('delete')} />}
      {/* Main Screen Content */}
      {offerAlerts && !selectedIdea && <Modal label="Publishing reminders" className="loam-modal" onClose={closeNotificationOffer}>
        <h2>Publishing reminders</h2>
        <ReminderControls signedIn={!!email || offlineAccount} onEnabled={closeNotificationOffer} />
        <button type="button" className="loam-action-chip" onClick={closeNotificationOffer}>Close</button>
      </Modal>}
      {remindersOpen && <Modal label="Reminders" className="loam-modal loam-reminder-dialog" onClose={() => setRemindersOpen(false)}>
        <div className="loam-screen-header"><h2>Reminders</h2><button type="button" className="loam-icon-button" aria-label="Close reminders" onClick={() => setRemindersOpen(false)}><Icon name="close" /></button></div>
        <ReminderControls signedIn={!!email || offlineAccount} />
        {(offlineAccount || (sync.enabled && sync.state !== 'synced')) &&
          <p className="loam-muted" role="status">Push reminders use the last synced schedule. LOAM will sync pending changes automatically.</p>}
        {!reminders.length && <p>No reminders yet. Schedule a release to add one.</p>}
        <div className="loam-reminder-list">
        {reminders.filter(r => !r.advance || r.due > now).map(({item, at, advance}) => <button type="button" className="loam-tile w-full text-left" key={item.id + at}
          onClick={() => { setRemindersOpen(false); setSelectedIdea(item) }}>
          <strong>{item.title}</strong><br/>{advance ? 'Day before' : 'Due'} · {reminderDateTime(at, item.scheduleZone)}{item.scheduleZone && ' (' + scheduleZoneLabel(item.scheduleZone) + ')'}
        </button>)}
        </div>
      </Modal>}
      <main className="loam-workspace">
        {offlineAccount && <p className="loam-connection-banner" role="status">Using your account workspace on this device. Sync will resume after sign-in is restored.</p>}
        {!online && !offlineAccount && !sync.enabled && <p className="loam-connection-banner" role="status">You are offline. You can keep editing local drafts. AI needs an internet connection.</p>}
        <div className="loam-screen-header"><button type="button" className="loam-logo-menu" aria-label="Open navigation" aria-expanded={menuOpen} onClick={(event) => { event.currentTarget.focus({ preventScroll: true }); setMenuOpen(true) }}><Icon name="menu" /></button><LoamLogo dark={resolvedDark} className="loam-header-wordmark" /><button type="button" className="loam-icon-button reminder-bell" aria-label={due ? "Reminders due" : "Reminders"} onClick={() => setRemindersOpen(true)}><Bell size={21}/>{due && <i />}</button></div>
        {sync.enabled && <section className="account-sync" aria-label="Account sync">
          <span role="status" className={sync.state==='storage' || sync.state==='failed' ? '' : 'loam-sr-only'}>
            {sync.state==='synced' ? 'Synced to account' : sync.state==='failed' ? 'Waiting to sync. LOAM will retry automatically.' : sync.state==='storage' ? 'Cannot access device storage. Check available space and site permissions.' : 'Syncing…'}
          </span>
          {showSettings && sync.state==='synced' && !copied && (newIdeas.length>0 || newChats.length>0) && <button type="button" onClick={()=>setConfirmImport(true)}>Copy local work into my account</button>}
        </section>}
        {confirmImport && <Modal label="Copy local work" className="loam-modal" onClose={()=>setConfirmImport(false)}>
          <h2>Copy this browser’s local work?</h2>
          <p>Only continue if this local studio belongs to you. Copy {newIdeas.length} ideas including recordings and {newChats.length} chats to {email}. Existing account items and local originals stay in place.</p>
          <button type="button" className="loam-primary-button" onClick={()=>{
            setIdeas(current=>[...newIdeas,...current])
            setChatSessions(current=>[...newChats,...current])
            setConfirmImport(false)
            setCopied(true)
          }}>Copy to account</button>
          <button type="button" className="loam-inverse-button" onClick={()=>setConfirmImport(false)}>Cancel</button>
        </Modal>}
        {storageError && <p className="loam-tile" role="alert">Browser storage is unavailable or some records could not be read. Copy unsaved changes before reloading. Check browser storage and try again.</p>}
        <ErrorBoundary resetKey={showSettings ? 'settings' : showTrash ? 'trash' : activeTab}><Suspense fallback={<ScreenSkeleton variant={showSettings ? 'settings' : showTrash ? 'trash' : activeTab === 'calendar' ? 'calendar' : 'rhythm'} />}>
        {blocked.current.has(showSettings ? 'profile' : 'ideas') ? (
          <section className="loam-tile loam-recovery" role="alert">
            <h2>{showSettings ? 'Preferences' : 'Ideas'} could not be read</h2>
            <p>Check browser storage access, then reload. Do not clear site data while recovering your work.</p>
            <button className="loam-inverse-button" onClick={() => window.location.reload()}>Retry loading</button>
          </section>
        ) : showTrash ? (
          <TrashScreen
            trashedIdeas={trashedIdeas}
            onRestore={restoreIdea}
            onDeleteForever={permanentlyDeleteIdea}
            onClose={() => setShowTrash(false)}
          />
        ) : showSettings ? (
          <SettingsScreen
            draftPrefix={prefix}
            onReplay={() => { setReplay(true); setTour(0) }}
            email={email}
            onSaveName={saveName}
            onRequestDeleteAccount={onDeleteAccount ? () => setAccountDialog('delete') : undefined}
            profile={profile}
            setProfile={updatePreferences}
            onClose={() => setShowSettings(false)}
            onExitToLanding={() => { void signOut().catch(() => showToast('Could not sign out. Try again.')) }}
          />
        ) : (
          <>
            {activeTab === 'today' && (
              <TodayScreen
                rotation={rotation}
                profile={profile}
                ideas={activeIdeas}
                onCapture={voice => openNewIdeaModal(undefined, voice)}
                onImport={idea => openNewIdeaModal(idea)}
                onSelectIdea={setSelectedIdea}
                onOpenRhythm={() => setActiveTab('streak')}
                onOpenIdeas={() => setActiveTab('ideas')}
                onToggleIdeaStatus={(id, nextStatus) => {
                  const updatedAt = new Date().toISOString()
                  setIdeas(all => all.map(i => i.id === id ? recordIdeaWork({
                    ...i, status: nextStatus, updatedAt,
                    postedAt: i.postedAt ?? (nextStatus === 'posted' ? localDate() : undefined),
                  }, i) : i))
                }}
              />
            )}

            {activeTab === 'ideas' && (
              <IdeasScreen
                ideas={activeIdeas}
                order={profile.ideaOrder ?? 'newest'}
                onOrder={ideaOrder => updatePreferences(previous => ({ ...previous, ideaOrder }))}
                onSelectIdea={setSelectedIdea}
                onNewSeed={() => openNewIdeaModal()}
                onSwipeDelete={trashIdea}
                onSwipePrioritize={togglePinIdea}
                onOpenTrash={() => setShowTrash(true)}
              />
            )}

            {activeTab === 'calendar' && (
              <CalendarScreen
                draftPrefix={prefix}
                onCapture={() => openNewIdeaModal()}
                ideas={activeIdeas}
                onSelectIdea={setSelectedIdea}
                onScheduleIdea={(date, ideaOrNew) => {
                  if ('ideaId' in ideaOrNew) {
                    // Pick existing idea by id
                    setIdeas((all) =>
                      all.map((i) => (i.id === ideaOrNew.ideaId ? withSchedule(i, date, ideaOrNew.time) : i))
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
                    setIdeas((all) => [recordIdeaWork(withSchedule(newIdea, date, ideaOrNew.time)), ...all])
                  }
                  offerNotifications()
                  showToast(`Scheduled for ${date}`)
                }}
                onSwipeComplete={(id) => {
                  setIdeas((all) => all.map((i) => (i.id === id ? { ...i, status: 'posted', postedAt: i.postedAt ?? localDate() } : i)))
                  showToast('Marked as Completed')
                }}
                onSwipeDelete={trashIdea}
              />
            )}

            {activeTab === 'streak' && (
              <StreakScreen
                onCapture={() => openNewIdeaModal()}
                onSetGoal={(weeklyGoal) => updatePreferences((current) => ({ ...current, weeklyGoal }))}
                profile={profile}
                ideas={activeIdeas}
              />
            )}


          </>
        )}
      </Suspense></ErrorBoundary>
      {tour === null && activeTab === 'today' && !showTrash && !showSettings && !selectedIdea && !menuOpen && !assistantOpen && <InstallLoam />}
      </main>

      {(assistantVisited || assistantOpen) && <AssistantSheet state={online ? assistantState : "offline"} animate={profile.assistantAnimations !== false && pageVisible} open={assistantOpen} onClose={() => setAssistantOpen(false)} name={aiName}>
        <ErrorBoundary section="assistant"><Suspense fallback={<ScreenSkeleton variant="assistant" label="Opening your conversations" />}>
          {storageError && <p role="alert">Local storage is unavailable for some changes. Copy important messages before leaving.</p>}
          {blocked.current.has('chat_sessions') ? <section className="loam-tile loam-recovery">
            <h2>Conversation history could not be read</h2>
            <button className="loam-inverse-button" onClick={() => window.location.reload()}>Retry loading</button>
          </section> : <ClaudeScreen key={sync.received}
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
                    title: 'Untitled draft',
                    hook,
                    script: note,
                    status: 'scripted',
                  })
                }}
              />}
        </Suspense></ErrorBoundary>
      </AssistantSheet>}
      {!assistantOpen && !menuOpen && !selectedIdea && !keyboardOpen && <button type="button" className="loam-ai-float" data-state={online ? assistantState : 'offline'} data-animate={profile.assistantAnimations !== false && pageVisible} aria-label={`Open ${aiName}${!online ? ' (offline)' : ''}`} title={aiName} onClick={() => setAssistantOpen(true)}><AssistantAvatar state={online ? assistantState : "offline"} /></button>}

      <nav data-active={showSettings || showTrash ? undefined : activeTab} className="loam-navigation" aria-label="Primary">
        {([
          ['today', 'Today', 'today'],
          ['ideas', 'Idea bank', 'lightbulb'],
          ['calendar', 'Calendar', 'calendar_month'],
          ['streak', 'Rhythm', 'rhythm'],
        ] as const).map(([tab, label, icon]) => (
          <button key={tab} data-tab={tab} type="button" aria-label={label} title={label}
            onPointerDown={() => {
              if (tab === 'calendar') void import('./screens/CalendarScreen').catch(() => {})
              if (tab === 'streak') void import('./screens/StreakScreen').catch(() => {})
            }}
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

      {/* Idea Panel / Composer Drawer */}
      {(selectedIdea || isNewIdea || tour === 3) && (<ErrorBoundary section="editor" onClose={() => { setSelectedIdea(null); setIsNewIdea(false) }}><Suspense fallback={<ScreenSkeleton label="Opening your idea" variant="editor" />}>
        <IdeaDrawer focusVoice={!!voiceTarget && selectedIdea?.id === voiceTarget} saveError={saveError} preview={tour === 3}
          assistantState={online ? assistantState : 'offline'}
          animate={profile.assistantAnimations !== false && pageVisible}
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
          isNew={isNewIdea || tour === 3}
          aiAvailable={Boolean(email)}
          onClose={() => {
            setSelectedIdea(null)
            setIsNewIdea(false)
          }}
          onSave={saveIdea}
          onDelete={(draft) => trashIdea(draft.id, draft)}
          relatedIdeas={activeIdeas}
          topics={profile.topics}
          draftStorageKey={prefix + ":editing-draft"}
        />
      </Suspense></ErrorBoundary>)}
      {tour !== null && <StudioTour key={tour} step={tour} move={setTour} exit={exitTour}
        nameDraftKey={prefix + ':name-draft'} onSaveName={profile.name ? undefined : saveName} />}
    </div>
    </PushRegistrationContext>
  )
}
