import { useDictation } from '../lib/useDictation'
import { MinutePicker } from './MinutePicker'
import { AssistantAvatar } from './AssistantAvatar'
import { PadiLoading } from './PadiLoading'
import { titleFromNotes } from '../lib/ideaTitles'
import { deviceScheduleZone, reminderTimeLabel, scheduleZoneLabel } from '../lib/reminders'
import { writeVerified } from '../lib/recovery'
import { assistantFeedback, type AssistantState } from '../lib/feedback'
import { Icon } from './Icon'
import { Modal } from './Modal'
import { requestAi } from '../lib/ai'
import './IdeaDrawer.css'
import { RecordingPlayer } from './RecordingPlayer'
import { useEffect,useRef,useState } from 'react'
import type {
Attachment,
Idea,
Status
} from '../types'

function downloadDraft(idea: Idea) {
  const file = new Blob([JSON.stringify(idea, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = 'loam-idea-draft.json'
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

export function IdeaDrawer({
  focusVoice = false, preview = false, assistantState, animate, saveError,
  idea,
  isNew,
  aiAvailable,
  onClose,
  onSave,
  onDelete,
  relatedIdeas,
  topics,
  draftStorageKey,
}: {
  focusVoice?: boolean
  preview?: boolean
  saveError?: string | null
  assistantState: AssistantState
  animate: boolean
  idea: Idea
  isNew: boolean
  aiAvailable: boolean
  onClose: () => void
  onSave: (i: Idea, draftKey: string) => void
  onDelete: (draft: Idea) => void
  relatedIdeas: Idea[]
  draftStorageKey: string
  topics?: string
}) {
  const [storageKey] = useState(() => {
    if (preview) return draftStorageKey
    const alternate = draftStorageKey + ':' + idea.id
    try {
      const primary = JSON.parse(localStorage.getItem(draftStorageKey) ?? 'null')
      return (primary && primary.id !== idea.id) || localStorage.getItem(alternate) ? alternate : draftStorageKey
    } catch { return alternate }
  })
  const repairGeneratedTitle = (current: Idea) => {
    const note = current.note.trim()
    const source = [40, 80].includes(current.title.length) ? note : ''
    return source.length > current.title.length && source.startsWith(current.title)
      ? { ...current, title: titleFromNotes(source) }
      : current
  }
  const [draft, setDraft] = useState<Idea>(() => {
    if (preview) return idea
    try { const cached = JSON.parse(localStorage.getItem(storageKey) ?? 'null'); return repairGeneratedTitle(cached?.id === idea.id ? cached : idea) } catch { return repairGeneratedTitle(idea) }
  })
  const dirty = useRef(isNew && !preview && Boolean(idea.note || idea.title))
  const [draftPersistence, setDraftPersistence] = useState('')
  useEffect(() => {
    if (preview) return
    if (!dirty.current && draft !== idea && JSON.stringify(draft) !== JSON.stringify(idea)) dirty.current = true
    setDraftPersistence('')
    const timer = setTimeout(() => {
      if (!dirty.current) return
      try { writeVerified(storageKey, JSON.stringify(draft)); setDraftPersistence('Draft saved on this device.') }
      catch { setDraftPersistence('Could not save this draft on your device. Keep this window open and free some browser storage.') }
    }, 350)
    return () => clearTimeout(timer)
  }, [draft, storageKey, idea])
  const latestDraft = useRef(draft)
  latestDraft.current = draft
  useEffect(() => {
    const persist = () => { try { if (!preview && dirty.current) writeVerified(storageKey, JSON.stringify(latestDraft.current)) } catch { /* browser storage warning is shown in the editor */ } }
    window.addEventListener('pagehide', persist)
    return () => window.removeEventListener('pagehide', persist)
  }, [storageKey, idea])
  const related = relatedIdeas.filter((item) => item.id !== draft.id && (
    item.tags.some((tag) => draft.tags.includes(tag)) ||
    draft.title.toLowerCase().split(/\W+/).some((word) => word.length > 4 && item.title.toLowerCase().split(/\W+/).includes(word))
  )).slice(0, 5)
  const [development, setDevelopment] = useState<'angle' | 'research' | 'related' | null>(null)
  const [drawerTab, setDrawerTab] = useState<'details' | 'ai'>('details')

  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const discardDraft = () => {
    dirty.current = false
    try { localStorage.removeItem(storageKey); window.dispatchEvent(new Event('loam-workspace-change')) } catch { /* no content is transmitted */ }
    onClose()
  }

  const closeSafely = () => {
    if (isListening) { dictation.toggle(); return }
    if (busy) { setAiError('Please wait for the attachment to finish.'); return }
    if (isRecording) { setAiError('Stop your recording before closing.'); return }
    let recovered = false
    try { recovered = Boolean(localStorage.getItem(storageKey)) } catch { /* fall back to in-memory comparison */ }
    if (recovered || dirty.current || JSON.stringify(draft) !== JSON.stringify(idea)) {
      setConfirmDiscard(true)
      return
    }
    discardDraft()
  }

  const dictation = useDictation(words => setDraft(prev => ({
    ...prev, title: prev.title || titleFromNotes(words),
    note: prev.note ? prev.note.trimEnd() + ' ' + words : words,
  })))
  const isListening = dictation.phase !== 'idle'

  // Voice recording state
  const [isRecording, setIsRecording] = useState(false)
  const [recordingSeconds, setRecordingSeconds] = useState(0)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const [busy, setBusy] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const updateAttachment = (id: string, item?: Attachment) => {
    setDraft(prev => {
      const attachments = { ...prev.attachments }
      if (item) attachments[id] = item
      else delete attachments[id]
      return { ...prev, attachments }
    })
  }
  const addFiles = async (files: File[]) => {
    setBusy(true)
    try {
      for (const file of files) {
        const data = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader()
          reader.onload = () => resolve(String(reader.result))
          reader.onerror = reader.onabort = () => reject()
          reader.readAsDataURL(file)
        })
        updateAttachment(crypto.randomUUID(), {kind:'file', name:file.name, data})
      }
    } catch { setAiError('A document could not be read. Check the attachments and try again.') }
    finally { setBusy(false) }
  }
  const extras = Object.entries(draft.attachments ?? {})
  const firstExtra = extras.find(([,a]) => a.kind !== 'note' || a.text.trim())?.[1]
  const fallbackTitle = firstExtra?.kind === 'file' ? firstExtra.name : firstExtra?.kind === 'note' ? titleFromNotes(firstExtra.text) : 'Voice idea'
  const recordingTimerRef = useRef<any>(null)

  useEffect(() => {
    if (!isListening && !isRecording) return
    assistantFeedback('listening')
    return () => assistantFeedback('idle')
  }, [isListening, isRecording])

  const mounted = useRef(true)

  // Clean up on unmount
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      if (recordingTimerRef.current) clearInterval(recordingTimerRef.current)
      const recorder = mediaRecorderRef.current
      if (recorder?.state === 'recording') {
        recorder.onstop = null
        recorder.stop()
        recorder.stream.getTracks().forEach((track) => track.stop())
      }
    }
  }, [])

  // Voice recording
  const stopRequest = useRef<() => void>(() => {})
  const startVoiceRecording = async () => {
    setBusy(true)
    let acquired: MediaStream | undefined
    setAiError('')
    try {
      const stream = acquired = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (!mounted.current) { stream.getTracks().forEach((track) => track.stop()); return }
      const chunks: Blob[] = []
      const recorder = new MediaRecorder(stream, { audioBitsPerSecond: 32000 })
      const startedAt = Date.now()
      let requested = false
      stopRequest.current = () => {
        if (recorder.state === 'inactive') return
        requested = true
        recorder.stop()
      }
      recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data) }
      recorder.onerror = () => { requested = false }
      recorder.onstop = () => {
        clearInterval(recordingTimerRef.current)
        stream.getTracks().forEach(track => track.stop())
        mediaRecorderRef.current = null
        setIsRecording(false)
        setRecordingSeconds(0)
        if (!chunks.length) {
          setAiError('No audio came through. Check your microphone and try again.')
          return
        }
        const duration = Math.round((Date.now() - startedAt) / 1000)
        setBusy(true)
        const reader = new FileReader()
        reader.onerror = reader.onabort = () => setAiError('Could not read this recording. Please try again.')
        reader.onloadend = () => setBusy(false)
        reader.onload = () => {
          updateAttachment(crypto.randomUUID(), {kind:'voice', recording:{
            dataUrl: String(reader.result), duration, recordedAt: new Date().toISOString()
          }})
          if (!requested) setAiError('Recording was interrupted. Play back the captured audio before adding another clip.')
        }
        reader.readAsDataURL(new Blob(chunks, {type: recorder.mimeType || chunks[0].type}))
      }
      mediaRecorderRef.current = recorder
      recorder.start(1000)
      setIsRecording(true)

      setRecordingSeconds(0)
      recordingTimerRef.current = setInterval(() => {
        setRecordingSeconds((sec) => sec + 1)
      }, 1000)
    } catch {
      acquired?.getTracks().forEach(track => track.stop())
      setAiError('LOAM could not access your microphone. Check microphone permission in your browser settings, then try recording again.')
    } finally { setBusy(false) }
  }

  const stopVoiceRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      stopRequest.current()
    }
  }

  const deleteVoiceRecording = () => {
    setDraft((prev) => ({ ...prev, audioRecording: undefined }))
  }

  const aiRequest = useRef<AbortController | null>(null)
  useEffect(() => () => aiRequest.current?.abort(), [])
  const [aiPending, setAiPending] = useState(false)
  const [aiError, setAiError] = useState('')
  useEffect(() => { if (aiError) assistantFeedback('error') }, [aiError])
  const activity = isRecording || isListening ? 'listening' : assistantState
  const generateScript = async () => {
    if (!draft.title.trim() || aiPending) return
    aiRequest.current = new AbortController()
    setAiPending(true)
    setAiError('')
    try {
      const input = [
        'Title: ' + draft.title,
        draft.hook && 'Hook: ' + draft.hook,
        draft.note && 'Notes: ' + draft.note,
        draft.angle && 'Creator angle: ' + draft.angle,
        draft.transcript && 'Original transcript: ' + draft.transcript,
      ].filter(Boolean).join('\n')
      const script = await requestAi('script', input, aiRequest.current.signal)
      if (!mounted.current) return
      if (latestDraft.current.script?.trim() && !window.confirm('Replace the current script with the generated version?')) return
      setDraft((current) => ({ ...current, script, duration: '0:30' }))
    } catch (failure) {
      setAiError(failure instanceof Error ? failure.message : 'Could not create a script.')
    } finally {
      setAiPending(false)
    }
  }


  return (<>
    <Modal preview={preview} label={isNew ? "New idea" : "Edit idea"} className="loam-modal loam-drawer" onClose={closeSafely}>
      <div className="flex min-h-full flex-col">
        <header className="loam-editor-header">
          <button
            type="button"
            aria-label="Close idea"
            className="w-9 h-9 rounded-full flex items-center justify-center text-light-on-surface dark:text-dark-on-surface"
            onClick={closeSafely}
          >
            <Icon name="close" className="text-title-lg" />
          </button>
          {!preview && !(aiPending && activity === 'thinking') && !['idle', 'greeting'].includes(activity) && <span className="loam-editor-avatar" data-state={activity} data-animate={animate} role="status" aria-label={activity}>
            <AssistantAvatar state={activity} />
          </span>}
          <h2>{isNew ? "New idea" : "Edit idea"}</h2>
          <button
            type="button"
            className="loam-primary-button loam-editor-save"
            disabled={busy || isRecording || isListening || (!firstExtra && !draft.title.trim() && !draft.note.trim() && !draft.audioRecording)}
            onClick={() => onSave({ ...draft, title: draft.title.trim() || titleFromNotes(draft.note) || fallbackTitle, updatedAt: new Date().toISOString() }, storageKey)}
          >
            Save
          </button>
        </header>

        <div className="loam-editor-body">
          {saveError && <div className="loam-editor-save-error">
            <p role="alert">{saveError}</p>
            <button type="button" className="loam-action-chip" onClick={() => downloadDraft(draft)}>Download draft</button>
          </div>}
          {assistantState === 'offline' && <p role="status">Offline. Reconnect to generate a script.</p>}
          {aiError && <p role="alert">{aiError}</p>}
          <div data-tour={preview ? "methods" : undefined} className={preview ? undefined : "contents"}>
          <div className="loam-editor-title-field">
            <span aria-hidden="true" className="loam-editor-title">{draft.title || 'Idea title (optional)'}{' '}</span>
            <textarea rows={1}
              className="loam-editor-title"
              aria-label="Idea title"
              placeholder="Idea title (optional)"
              maxLength={200}
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value.replace(/[\r\n]+/g, ' ') })}
            />
          </div>

          {drawerTab === 'details' && (
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Notes
                </span>
                <textarea
                  className="loam-idea-notes rounded-lg border border-light-outline-variant/60 dark:border-dark-outline-variant/60 bg-light-surface-container-low dark:bg-dark-surface-container p-gutter-md text-body-md text-light-on-surface dark:text-dark-on-surface outline-none focus:border-light-primary"
                  rows={4}
                  placeholder="What’s the idea?"
                  value={draft.note}
                  onChange={(e) => { setDraft({ ...draft, note: e.target.value }) }}
                />
              </label>

          )}
          <div className="loam-voice-tools">
            <div className="flex items-center gap-2">
              {/* 2.1: Speech-to-text toggle */}
              <button
                type="button"
                className={`flex-1 py-1.5 px-3 rounded-full text-label-sm font-label flex items-center justify-center gap-1.5 border transition-colors ${isListening
                  ? 'bg-red-500 text-white border-red-500 record-pulse'
                  : 'bg-light-surface-lowest dark:bg-dark-surface-container-high border-light-outline-variant/60 text-light-on-surface'
                  }`}
                disabled={busy || isRecording || dictation.phase==='finishing'}
                onClick={()=>{
                  setDrawerTab('details')
                  dictation.toggle()
                }}
              >
                <Icon name={isListening ? 'graphic_eq' : 'mic'} className="text-[17px]" />
                <span>{dictation.phase==='finishing' ? 'Finishing…' : isListening ? 'Stop dictation' : 'Speech to Text'}</span>
              </button>

              {/* 2.2: Voice recorder button */}
              {!isRecording ? (
                <button
                  type="button"
                  className="flex-1 py-1.5 px-3 rounded-full text-label-sm font-label flex items-center justify-center gap-1.5 border bg-light-surface-lowest dark:bg-dark-surface-container-high border-light-outline-variant/60 text-light-on-surface"
                  autoFocus={focusVoice && !preview} data-voice={focusVoice}
                  disabled={busy || isListening} onClick={startVoiceRecording}
                >
                  <Icon name="fiber_manual_record" className="text-[17px]" />
                  <span>Record Voice</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="flex-1 py-1.5 px-3 rounded-full text-label-sm font-label flex items-center justify-center gap-1.5 border bg-red-600 text-white border-red-600 record-pulse"
                  onClick={stopVoiceRecording}
                >
                  <Icon name="stop" className="text-[17px]" />
                  <span>Stop ({recordingSeconds}s)</span>
                </button>
              )}
            </div>

            {isListening && <p className="loam-dictation" role="status">
              {dictation.preview || (dictation.phase==='preparing' ? 'Starting microphone…' : dictation.phase==='starting' ? 'Starting microphone…' : dictation.phase==='finishing' ? 'Adding words to Notes…' : 'Listening… Speak now.')}
            </p>}
            {dictation.problem && <p className="loam-muted text-sm" role="alert">{dictation.problem}</p>}

            {/* Live Audio Recording Player if recorded */}
            {draft.audioRecording && (
              <div className="mt-2 p-2 rounded bg-light-surface-lowest dark:bg-dark-surface-container-high flex flex-col gap-1 border border-light-outline-variant/40">
                <div className="flex items-center justify-between text-[11px] font-mono">
                  <span>VOICE NOTE ATTACHED</span>
                  <button type="button" onClick={deleteVoiceRecording} className="text-red-500 hover:underline">
                    Remove
                  </button>
                </div>
                <RecordingPlayer key={draft.audioRecording.recordedAt} recording={draft.audioRecording} />
              </div>
            )}
          </div>

          </div>
          <div className="loam-attachments">
            {extras.map(([id,a],index) => <section className="loam-attachment" key={id}>
              <div>
                {a.kind === 'file'
                  ? <a download={a.name} href={a.data.startsWith('data:') ? a.data : undefined}>{a.name}</a>
                  : <strong>{a.kind === 'voice' ? 'Voice note' : 'Note'} {index+1}</strong>}
                <button type="button" onClick={() => updateAttachment(id)}>Remove</button>
              </div>
              {a.kind === 'voice' && <RecordingPlayer recording={a.recording} />}
              {a.kind === 'note' && <textarea aria-label={'Additional note '+(index+1)} rows={3}
                value={a.text} onChange={e => updateAttachment(id,{kind:'note',text:e.target.value})} />}
            </section>)}
            <div className="loam-editor-suggestions">
              <button className="loam-action-chip" type="button" onClick={() => updateAttachment(crypto.randomUUID(),{kind:'note',text:''})}>+ Add note</button>
              <button className="loam-action-chip" type="button" disabled={busy || isRecording} onClick={() => fileInput.current?.click()}>+ Attach documents</button>
              <input hidden type="file" multiple ref={fileInput} onChange={e => {
                void addFiles(Array.from(e.target.files ?? []))
                e.target.value = ''
              }} />
            </div>
          </div>
          {!preview && <p role="status" className="loam-muted loam-draft-status">{draftPersistence}</p>}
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
              <Icon name="auto_awesome" className="text-title-md" />
              Script
            </button>
          </div>

          {drawerTab === 'details' ? (
            <div className="flex flex-col gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  STAGE
                </span>
                <select
                  className="rounded-lg border border-light-outline-variant/60 dark:border-dark-outline-variant/60 bg-light-surface-container-low dark:bg-dark-surface-container p-gutter-md text-body-md text-light-on-surface dark:text-dark-on-surface outline-none focus:border-light-primary"
                  value={draft.status}
                  onChange={(e) => setDraft({ ...draft, status: e.target.value as Status })}
                >
                  <option value="seed">Idea</option>
                  <option value="sprouting">Drafting</option>
                  <option value="scripted">Draft ready</option>
                  <option value="posted">Published</option>
                </select>
              </label>

              <details className="loam-editor-options"><summary>Schedule</summary>
              <div className="loam-editor-date-fields">
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    DATE
                  </span>
                  <input
                    type="date"
                    className="rounded-lg border border-light-outline-variant/60 dark:border-dark-outline-variant/60 bg-light-surface-container-low dark:bg-dark-surface-container p-2 text-body-md text-light-on-surface dark:text-dark-on-surface outline-none focus:border-light-primary"
                    value={draft.scheduledFor || ''}
                    onChange={(e) => setDraft({ ...draft, scheduledFor: e.target.value, scheduleZone: deviceScheduleZone() })}
                  />
                </label>

                <div className="flex flex-col gap-gutter-xs">
                  <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    TIME
                  </span>
                  <MinutePicker value={draft.scheduledTime} onChange={scheduledTime=>setDraft({...draft,scheduledTime,scheduleZone:deviceScheduleZone()})} />
                </div>
              </div>

              <p className="loam-muted text-sm">Automatic reminders the day before and at {reminderTimeLabel(draft.scheduledTime)} ({scheduleZoneLabel(draft.scheduleZone)}).</p>
              {draft.scheduledFor && draft.scheduleZone && draft.scheduleZone !== deviceScheduleZone() &&
                <button type="button" className="loam-action-chip" onClick={() => setDraft({...draft,scheduleZone:deviceScheduleZone()})}>Use this device’s time zone</button>}
              </details>
          {!isNew && <details className="loam-editor-options"><summary className="loam-develop-heading">Develop this idea</summary>
            <div className="loam-editor-fields">
            <label>Your next small step<input maxLength={200} value={draft.nextStep ?? ''} placeholder="Choose a hook or add an example"
              onChange={(event) => setDraft((current) => ({ ...current, nextStep: event.target.value }))} /></label>
            <div className="loam-editor-suggestions">{['Sketch the next step', 'Add a detail', 'Make a rough draft'].map((step) => <button type="button" className="loam-action-chip" key={step} onClick={() => setDraft((current) => ({ ...current, nextStep: step }))}>{step}</button>)}</div>
            <label>What surprised you about this?<textarea value={draft.angle ?? ''} maxLength={2000} onChange={(event) => setDraft((current) => ({ ...current, angle: event.target.value }))} /></label>

            <label>Recording transcript<textarea value={draft.transcript ?? ''} onChange={(event) => setDraft((current) => ({ ...current, transcript: event.target.value }))} /></label>
            <fieldset className="loam-editor-checklist"><legend>Ready to make</legend>
            {[
              { item: 'Opening chosen', label: 'Starting point chosen' },
              { item: 'Example prepared', label: 'References or examples collected' },
              { item: 'Shot setup ready', label: 'Materials or tools ready' },
              { item: 'First take recorded', label: 'First version made' },
            ].map(({ item, label }) => <label key={item}><input type="checkbox" checked={draft.filmingChecklist?.includes(item) ?? false} onChange={(event) => setDraft((current) => ({ ...current, filmingChecklist: event.target.checked ? [...(current.filmingChecklist ?? []), item] : current.filmingChecklist?.filter((value) => value !== item) }))} /> {label}</label>)}
            </fieldset>
            </div>
          </details>}

              {!isNew && (
                <div className="pt-gutter-md">
                  <button
                    type="button"
                    className="text-light-error dark:text-dark-error text-body-sm font-label"
                    onClick={() => onDelete(draft)}
                  >
                    Move to Trash
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-gutter-md">
              {!aiAvailable && <p className="loam-muted">Sign in to generate a script.</p>}
              <button
                type="button"
                className="tap-feedback rounded-lg border border-light-outline-variant/60 dark:border-dark-outline-variant/60 p-gutter-md flex items-center gap-gutter-md bg-light-surface-container-low dark:bg-dark-surface-container text-left"
                onClick={generateScript}
                disabled={!aiAvailable || aiPending || assistantState === 'offline' || !draft.title.trim()}
              >
                <span className="loam-script-action-icon" aria-hidden="true">
                  {aiPending ? <PadiLoading size="inline" animate={animate} /> : <Icon name="edit_note" className="text-title-lg text-light-primary dark:text-dark-primary" />}
                </span>
                <div className="flex flex-col">
                  <span className="font-title text-title-md">{aiPending ? 'Drafting…' : 'Draft a 30-second script'}</span>
                  <small className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Hook, beats, and a natural CTA
                  </small>
                </div>
              </button>
              <span className="loam-sr-only" role="status">{aiPending ? 'Drafting a script…' : ''}</span>


              <div className="loam-development">
                <p>Choose how to develop this idea</p>
                <div>
                  <button type="button" aria-pressed={development === 'angle'} onClick={() => setDevelopment('angle')}>Find an angle</button>
                  <button type="button" aria-pressed={development === 'research'} onClick={() => setDevelopment('research')}>Plan the research</button>
                  <button type="button" aria-pressed={development === 'related'} onClick={() => setDevelopment('related')}>Compare past ideas</button>
                </div>
                {development === 'angle' && (
                  <p>For “{draft.title || 'this idea'}”, pick one audience question you can answer with a specific example.{topics && ` Consider how it connects to your topics: ${topics}.`}</p>
                )}
                {development === 'research' && (
                  <p>Write down the claim you want to make, find the original source, and record its date and link in your idea notes. Check what the source actually supports before writing the hook.</p>
                )}
                {development === 'related' && (related.length ? (
                  <ul className="list-disc pl-5">
                    {related.map((item) => <li key={item.id}>{item.title} ({{
                      seed: 'Idea',
                      sprouting: 'Drafting',
                      scripted: 'Draft ready',
                      posted: 'Published',
                    }[item.status]})</li>)}
                  </ul>
                ) : <p>No ideas share a tag or a title keyword yet. Add tags to help LOAM find connections.</p>)}
              </div>

              <label className="grid gap-2">
                Hook
                <input className="loam-field" value={draft.hook ?? ''}
                  onChange={(event) => setDraft((idea) => ({ ...idea, hook: event.target.value }))} />
              </label>
              <label className="grid gap-2">
                Script
                <textarea className="loam-field min-h-40" value={draft.script ?? ''}
                  onChange={(event) => setDraft((idea) => ({ ...idea, script: event.target.value }))} />
              </label>
            </div>
          )}
        </div>
      </div>
    </Modal>
    {confirmDiscard && <Modal label="Discard changes?" className="loam-modal loam-discard-modal" onClose={() => setConfirmDiscard(false)}>
      <h2>Discard changes?</h2>
      <p className="loam-muted">Keep a draft to continue later, or discard these edits.</p>
      <div className="loam-confirm-actions">
        <button type="button" autoFocus className="loam-inverse-button" onClick={() => setConfirmDiscard(false)}>Keep editing</button>
        <button type="button" className="loam-primary-button" onClick={() => {
          try {
            writeVerified(storageKey, JSON.stringify(latestDraft.current))
            onClose()
          } catch {
            setConfirmDiscard(false)
            setDraftPersistence('Could not keep this draft. Copy your changes before leaving.')
          }
        }}>Keep draft and close</button>
        <button type="button" className="loam-destructive-button" onClick={discardDraft}>Discard changes</button>
      </div>
    </Modal>}
  </>)
}
