import { Sun, Moon, Monitor } from 'lucide-react'
import { InstallLoam } from '../components/InstallLoam'
import { ProfileNameForm } from '../components/ProfileNameForm'
import { Icon } from '../components/Icon'
import { useState } from 'react'
import { Modal } from '../components/Modal'
import type {
AccentChoice,
Profile
} from '../types'


export function SettingsScreen({
  onReplay,
  onSaveName,
  profile,
  setProfile,
  email,
  onClose,
  onExitToLanding,
  onDeleteAccount,
}: {
  onReplay: () => void
  onSaveName: (name: string) => Promise<void>
  profile: Profile
  setProfile: React.Dispatch<React.SetStateAction<Profile>>
  email?: string
  onClose: () => void
  onExitToLanding?: () => void
  onDeleteAccount?: () => Promise<boolean>
}) {
  const [keptAppearance, setKeptAppearance] = useState(() => ({ themeMode: profile.themeMode, dark: profile.dark, accent: profile.accent }))
  const appearanceChanged = keptAppearance.themeMode !== profile.themeMode || keptAppearance.accent !== profile.accent
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [newTopic, setNewTopic] = useState('')
  const topics = (profile.topics ?? '').split(',').map((topic) => topic.trim()).filter(Boolean)
  const addTopic = () => {
    const topic = newTopic.trim().replace(/,/g, ' ').slice(0, 60)
    if (!topic || topics.some((existing) => existing.toLocaleLowerCase() === topic.toLocaleLowerCase())) return
    setProfile((current) => ({ ...current, topics: [...topics, topic].join(', ') }))
    setNewTopic('')
  }
  const accents: { id: AccentChoice; label: string; swatchClass: string }[] = [
    { id: 'sage', label: 'Fern', swatchClass: 'bg-[#38734e]' },
    { id: 'terracotta', label: 'Lagoon', swatchClass: 'bg-[#256d6a]' },
    { id: 'slate', label: 'Sky', swatchClass: 'bg-[#365e92]' },
    { id: 'ochre', label: 'Iris', swatchClass: 'bg-[#635582]' },
  ]

  return (
    <>
      {/* Settings */}
      <section className="flex items-center justify-between">
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-display-lg-mobile text-light-on-surface dark:text-dark-on-surface">Settings</h1>
        </div>
        <button
          type="button"
          className="loam-primary-button"
          onClick={onClose}
        >
          Close
        </button>
      </section>

      <section className="loam-tile grid gap-3">
        <h2 className="text-title-md">Your profile</h2>
        <ProfileNameForm name={profile.name} onSave={onSaveName} />
        <label className="loam-compact-field">AI helper name
          <input type="text" maxLength={60} value={profile.customAiName ?? ''} placeholder="Studio AI"
            onChange={(event) => setProfile((current) => ({ ...current, customAiName: event.target.value }))} />
        </label>
      </section>

      <section className="loam-tile loam-preferences" aria-label="Appearance">
        <h2 className="text-title-md">Appearance</h2>

        <div id="theme-mode" role="group" aria-label="Theme">
          {([['light','Light',Sun],['dark','Dark',Moon],['system','System',Monitor]] as const).map(([mode,label,Symbol]) =>
            <button type="button" key={mode} aria-pressed={(profile.themeMode ?? (profile.dark ? 'dark' : 'light')) === mode}
              onClick={() => setProfile(current => ({ ...current, themeMode: mode, dark: mode === 'system' ? current.dark : mode === 'dark' }))}>
              <Symbol size={20}/>{label}
            </button>)}
        </div>
        {/SamsungBrowser\//.test(navigator.userAgent) && <details className="loam-muted text-sm">
          <summary>Colors look different in Samsung Internet?</summary>
          <p>In Samsung Internet, open Settings → Webpage view and scrolling → Dark mode. Turn off “Force Dark mode for web content” so LOAM can use the theme you select.</p>
        </details>}
        <div className="loam-settings-row"><span>Assistant animations</span><button type="button" className="loam-switch" role="switch" aria-label="Assistant animations" aria-checked={profile.assistantAnimations !== false} onClick={() => setProfile((current) => ({ ...current, assistantAnimations: current.assistantAnimations === false }))}><span /></button></div>
        <div className="loam-settings-row"><span>Studio accent</span>
        <div className="loam-accent-options">
          {accents.map((acc) => (
            <button
              key={acc.id}
              aria-pressed={profile.accent === acc.id}
              type="button"
              className="loam-accent-option"
              title={acc.label}
              aria-label={`${acc.label} accent`}
              onClick={() => setProfile((p) => ({ ...p, accent: acc.id }))}
            >
              <span className={`w-6 h-6 rounded-full ${acc.swatchClass}`} />
              <span className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
                {acc.label}
              </span>
            </button>
          ))}
        </div>
        </div>
        {appearanceChanged && <div className="loam-appearance-decision"><button type="button" className="loam-primary-button" onClick={() => setKeptAppearance({ themeMode: profile.themeMode, dark: profile.dark, accent: profile.accent })}>Keep</button><button type="button" className="loam-inverse-button" onClick={() => setProfile((current) => ({ ...current, ...keptAppearance }))}>Revert</button></div>}
      </section>

      <section className="loam-tile loam-preferences" aria-label="Homepage">
        <h2 className="text-title-md">Homepage</h2>
        <label>Studio name<input type="text" maxLength={80} placeholder={profile.name ? `${profile.name}'s studio` : 'Your studio'} value={profile.studioName ?? ''}
          onChange={(event) => setProfile((current) => ({ ...current, studioName: event.target.value }))} /></label>

        {([{ key: 'morningNudge', label: 'Show streak in summary', checked: profile.morningNudge },
          { key: 'showStreak', label: 'Publishing Rhythm', checked: profile.showStreak !== false },
          { key: 'resurfaceSeeds', label: 'Resurfaced ideas', checked: profile.resurfaceSeeds }] as const).map(({ key, label, checked }) =>
          <div className="loam-screen-header" key={key}><span>{label}</span><button type="button" role="switch" aria-label={label} aria-checked={checked}
            className="loam-switch" onClick={() => setProfile((current) => ({ ...current, [key]: !checked }))}><span /></button></div>)}
      </section>
      <section className="loam-tile loam-preferences" aria-label="Publishing preferences">
        <div className="loam-settings-row"><label htmlFor="weekly-target">Weekly posting target</label>
          <div className="loam-stepper"><button type="button" aria-label="Decrease weekly target" disabled={profile.weeklyGoal <= 1} onClick={() => setProfile((current) => ({ ...current, weeklyGoal: Math.max(1, current.weeklyGoal - 1) }))}>-</button>
            <input id="weekly-target" type="number" min={1} max={99} value={profile.weeklyGoal} onChange={(event) => { const goal = event.currentTarget.valueAsNumber; if (Number.isInteger(goal) && goal >= 1 && goal <= 99) setProfile((current) => ({ ...current, weeklyGoal: goal })) }} />
            <button type="button" aria-label="Increase weekly target" disabled={profile.weeklyGoal >= 99} onClick={() => setProfile((current) => ({ ...current, weeklyGoal: Math.min(99, current.weeklyGoal + 1) }))}>+</button></div>
        </div>
        <div className="loam-topic-editor"><label htmlFor="new-topic">Content topics</label>
        <div className="loam-topic-chips">{topics.map((topic) => <span className="loam-topic-chip" key={topic}>{topic}<button type="button" aria-label={`Remove topic ${topic}`} onClick={() => setProfile((current) => ({ ...current, topics: topics.filter((value) => value !== topic).join(', ') }))}><Icon name="close" /></button></span>)}</div>
        <div className="loam-topic-add"><input id="new-topic" value={newTopic} maxLength={60} placeholder="Add a topic" onChange={(event) => setNewTopic(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); addTopic() } }} /><button type="button" className="loam-icon-button" aria-label="Add topic" disabled={!newTopic.trim()} onClick={addTopic}><Icon name="add" /></button></div>
        </div>
      </section>
      <section className="loam-tile rhythm-card">
        <h2>Studio tour</h2>
        <button type="button" className="loam-inverse-button" onClick={onReplay}>Replay studio tour</button>
      </section>
      <InstallLoam settings />
      {email && <section className="rounded-lg bg-light-surface-container-low/85 dark:bg-dark-surface-container/85 border border-light-outline-variant/60 dark:border-dark-outline-variant/60 p-gutter-lg flex flex-col gap-3">
        <div className="flex flex-col gap-gutter-xs">
          <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">Account</h2>
          <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Drafts use this browser’s storage. Keep a copy of important work.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <button
            type="button"
            onClick={onExitToLanding}
            className="loam-primary-button flex-1 flex items-center justify-center gap-2"
          >
            <Icon name="public" className="text-sm" />
            <span>{email ? 'Sign out' : 'Close local studio'}</span>
          </button>
          {onDeleteAccount && (
            <button type="button" className="loam-inverse-button" onClick={() => setConfirmDelete(true)}>Delete account</button>
          )}
        </div>
      </section>}
      {confirmDelete && onDeleteAccount && (
        <Modal label="Delete your account" className="loam-modal" onClose={() => { if (!deleting) setConfirmDelete(false) }}>
          <div className="grid gap-4">
            <h2 className="text-headline-md">Delete your account?</h2>
            <p>This permanently deletes your Loam account, its synced workspace and its copy on this device.</p>
            {deleteError && <p role="alert">{deleteError}</p>}
            <div className="flex flex-wrap gap-2">
              <button type="button" className="loam-inverse-button" disabled={deleting} onClick={() => { setDeleteError(''); setConfirmDelete(false) }}>Cancel</button>
              <button type="button" className="loam-primary-button" disabled={deleting} onClick={async () => {
                setDeleting(true)
                setDeleteError('')
                try {
                  if (!await onDeleteAccount()) setDeleteError('Could not delete your account. Try again in a minute.')
                } catch {
                  setDeleteError('Could not confirm account deletion. Try again in a minute.')
                } finally {
                  setDeleting(false)
                }
              }}>{deleting ? 'Deleting…' : 'Delete account'}</button>
            </div>
          </div>
        </Modal>
      )}
    </>
  )
}
