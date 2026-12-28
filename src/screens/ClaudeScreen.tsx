import { PadiReplyText } from '../components/PadiReplyText'
import './ClaudeScreen.css'
import { writeVerified } from '../lib/recovery'
import { PadiLoading } from '../components/PadiLoading'
import { useConnectivity } from '../lib/connectivity'
import { Modal } from '../components/Modal'
import { Icon } from '../components/Icon'
import { requestAi } from '../lib/ai'
import { padiQuickTurn, PADI_INPUT_LIMIT, PADI_REPLY_VARIANTS, PADI_REQUEST_SEPARATOR } from '../../supabase/functions/_shared/padi-turn'
import { useEffect, useRef, useState } from 'react'
import type {
ChatMessage,
ChatSession,
Idea,
Status
} from '../types'


const starters = [
  { label: 'Find an opening hook', message: 'Help me write an opening hook for this idea: ' },
  { label: 'Plan the next step', message: 'Help me choose one practical next step for this idea: ' },
  { label: 'Outline a draft', message: 'Help me outline a first draft in a format that suits this idea: ' },
]

export function ClaudeScreen({
  onSignIn,
  draftStorageKey,
  contextIdea,
  aiName,
  aiAvailable,
  animate,
  sessions,
  ideas,
  onSaveSessions,
  onMoveToScripted,
}: {
  onSignIn: () => void
  draftStorageKey: string
  contextIdea?: Idea
  aiName: string
  aiAvailable: boolean
  animate: boolean
  sessions: ChatSession[]
  ideas: Idea[]
  onSaveSessions: React.Dispatch<React.SetStateAction<ChatSession[]>>
  onMoveToScripted: (hook: string, note: string) => void
}) {
  const [activeSessionId, setActiveSessionId] = useState<string | null>(() => sessions[0]?.id ?? null)
  const [showNewChatPicker, setShowNewChatPicker] = useState(false)
  const [pickerCategory, setPickerCategory] = useState<Status>('seed')
  const [inputText, setInputText] = useState(() => { try { return localStorage.getItem(draftStorageKey) ?? '' } catch { return '' } })
  const online = useConnectivity()
  const sending = useRef(false)
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])
  const composer = useRef<HTMLInputElement>(null)
  const [slow, setSlow] = useState(false)
  const [draftError, setDraftError] = useState(false)
  useEffect(() => {
    try { writeVerified(draftStorageKey, inputText); setDraftError(false) }
    catch { setDraftError(true) }
  }, [inputText, draftStorageKey])
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  const activeSession = sessions.find((s) => s.id === activeSessionId)

  const handleStartNewSessionWithIdea = (idea?: Idea) => {
    const newSession: ChatSession = {
      id: crypto.randomUUID(),
      title: idea ? `Studio: ${idea.title}` : 'Studio Session',
      ideaId: idea?.id,
      ideaTitle: idea?.title,
      createdAt: new Date().toISOString().slice(0, 10),
      updatedAt: 'Just now',
      messages: [],
    }

    onSaveSessions((prev) => [newSession, ...prev])
    setActiveSessionId(newSession.id)
    setShowNewChatPicker(false)
  }

  const handleSendMessage = async () => {
    const text = inputText.trim()
    if (!text || !activeSession || sending.current || !aiAvailable || !online) return
    sending.current = true
    request.current = new AbortController()
    const slowTimer = setTimeout(() => setSlow(true), 8000)
    setPending(true)
    setError('')
    try {
      // Greetings and clarifications do not need earlier chat text.
      const quickTurn = padiQuickTurn(text)
      const greeting = quickTurn === 'greeting'
      const available = PADI_INPUT_LIMIT - text.length - PADI_REQUEST_SEPARATOR.length
      let context: string | undefined
      if (!quickTurn && available > 0) {
        const title = activeSession.ideaTitle ? ('Idea title: ' + activeSession.ideaTitle + '\n').slice(0, available) : ''
        const remaining = available - title.length
        const history = remaining > 0 ? activeSession.messages.slice(-8)
          .map(message => (message.sender === 'user' ? 'User: ' : 'Assistant: ') + message.text)
          .join('\n').slice(-remaining) : ''
        context = (title + history).trim() || undefined
      }
      const reply = await requestAi({
        feature: 'brainstorm', input: text, context,
        linkedIdea: greeting ? Boolean(activeSession.ideaId) : undefined,
        hasHistory: greeting ? activeSession.messages.length > 0 : undefined,
        replyVariant: quickTurn ? Math.floor(activeSession.messages.length / 2) % PADI_REPLY_VARIANTS : undefined,
      }, request.current.signal)
      const timestamp = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
      const messages: ChatMessage[] = [
        { id: crypto.randomUUID(), sender: 'user', text, timestamp },
        { id: crypto.randomUUID(), sender: 'claude', text: reply, timestamp },
      ]
      onSaveSessions((previous) => previous.map((chat) => chat.id === activeSession.id
        ? { ...chat, updatedAt: timestamp, messages: [...chat.messages, ...messages] }
        : chat))
      setInputText((current) => current.trim() === text ? '' : current)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not get an AI response.')
    } finally {
      clearTimeout(slowTimer)
      sending.current = false
      setSlow(false)
      setPending(false)
    }
  }

  if (!aiAvailable) return (
    <>
      <header className="loam-screen-header"><h1>{aiName}</h1></header>
      <section className="loam-tile"><p>Get help exploring an idea, planning your next step, or outlining a draft. Sign in to start a conversation.</p><button type="button" className="loam-inverse-button" onClick={onSignIn}>Go to sign in</button></section>
    </>
  )

  return (
    <>
      <header className="loam-screen-header">
        <h1>{aiName}</h1>
        <button type="button" className="loam-icon-button" aria-label="Start new session"
          onClick={() => setShowNewChatPicker(true)}>
          <Icon name="add" />
        </button>
      </header>

      {!online && <p className="loam-connection-banner" role="status">You are offline. Reconnect to send a message.</p>}
      {contextIdea && !activeSession && <button type="button" className="loam-inverse-button" onClick={() => handleStartNewSessionWithIdea(contextIdea)}>Work on {contextIdea.title}</button>}
      {activeSession ? (
        <div className="loam-chat flex flex-col gap-4">
          <header className="loam-screen-header loam-muted">
            <button type="button" className="loam-inverse-button shrink-0" onClick={() => setActiveSessionId(null)}>
              <Icon name="arrow_back" /> Sessions
            </button>
            <span className="line-clamp-2 text-right">{activeSession.title}</span>
          </header>

          {activeSession.messages.length === 0 && <section className="loam-chat-starters">
            <h2>What are you working on?</h2>
            <p className="loam-muted">Share a rough idea or pick a starting point.</p>
            {!inputText && <div>{starters.map(({ label, message }) => (
              <button type="button" key={label} onClick={() => {
                setInputText(message)
                composer.current?.focus()
              }}>{label}</button>
            ))}</div>}
          </section>}
          {/* Messages */}
          <div className="flex flex-col gap-3">
            {activeSession.messages.map((msg) =>
              msg.sender === 'user' ? (
                <div key={msg.id} className="loam-feature loam-chat-user self-end">
                  {msg.text}
                </div>
              ) : (
                <article key={msg.id} className="loam-chat-reply">
                  <header><strong>{aiName}</strong><span>{msg.timestamp}</span></header>
                  <PadiReplyText text={msg.text} />
                  {msg.hook && <section className="loam-reply-hook">
                    <h3>Opening hook</h3>
                    <p>{msg.hook}</p>
                  </section>}
                  {!!msg.shotList?.length && <section className="loam-reply-text">
                    <h3>Shot list</h3>
                    <ul>{msg.shotList.map((shot, index) => <li key={index}>{shot}</li>)}</ul>
                  </section>}
                  <footer className="loam-reply-actions">
                    <button
                      type="button"
                      className="loam-inverse-button"
                      onClick={() => {
                        if (navigator.clipboard) {
                          void navigator.clipboard.writeText([msg.text, msg.hook, ...msg.shotList ?? []].filter(Boolean).join('\n\n')).catch(() => setError('Could not copy the response.'))
                        }
                      }}
                    >
                      Copy response
                    </button>
                    <button
                      type="button"
                      className="loam-inverse-button"
                      onClick={() => onMoveToScripted(msg.hook || activeSession.title, msg.text)}
                    >
                      Open as idea draft
                    </button>
                  </footer>
                </article>
              )
            )}
          </div>

          {pending && <div className="loam-ai-loading">
            <PadiLoading row animate={animate} label="Writing a response…" />
            {slow && <p className="loam-muted" role="status">Your connection or the assistant is taking longer than usual. Your message is still here.</p>}
          </div>}
          {error && <div role="alert"><p>{error}</p><button type="button" className="loam-inverse-button" disabled={pending || !online} onClick={handleSendMessage}>Try again</button></div>}
          {draftError && <p role="alert">Cannot save this message locally. Copy your text before leaving.</p>}
          {/* Composer */}
          <div className="composer-bar sticky bottom-24">
            <input
              type="text"
              ref={composer}
              aria-label="Message"
              placeholder={`Ask ${aiName}...`}
              maxLength={PADI_INPUT_LIMIT}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
            />
            <button
              type="button"
              className="w-8 h-8 rounded-full bg-light-primary text-white flex items-center justify-center shrink-0"
              aria-label="Send message"
              disabled={pending || !inputText.trim() || !online}
              onClick={handleSendMessage}
            >
              <Icon name="arrow_forward" className="text-title-md -rotate-90" />
            </button>
          </div>
        </div>
      ) : (
        /* Sessions List View */
        <div className="flex flex-col gap-4 relative">
          <div className="flex flex-col gap-2">
            {sessions.length ? <h2 className="loam-chat-list-title">Conversations</h2> : <section className="loam-tile loam-chat-starters">
              <h2>Develop an idea</h2>
              <p className="loam-muted">Explore an idea, choose a next step, or outline a first draft.</p>
              <button type="button" className="loam-primary-button" onClick={() => handleStartNewSessionWithIdea()}>Start a conversation</button>
            </section>}
            {sessions.map((session) => (
              <button type="button"
                key={session.id}
                className="loam-chat-session tap-feedback"
                onClick={() => setActiveSessionId(session.id)}
              >
                <div>
                  <h3>{session.title}</h3>
                  <span>
                    {session.updatedAt}
                  </span>
                </div>
                {session.ideaTitle && (
                  <span className="loam-chat-linked">
                    Linked to: {session.ideaTitle}
                  </span>
                )}
                <p className="line-clamp-1">
                  {session.messages[session.messages.length - 1]?.text || 'No messages yet.'}
                </p>
              </button>
            ))}
          </div>

        </div>
      )}

      {/* New Session Picker Modal with 4 Categories */}
      {showNewChatPicker && (
        <Modal label="Start a new session" className="loam-modal" onClose={() => setShowNewChatPicker(false)}>
          <div className="grid gap-4">
            <header className="flex items-center justify-between border-b border-light-outline-variant/40 pb-2">
              <div>
<h3 className="font-headline text-headline-md">Start a session</h3>
              </div>
              <button type="button" onClick={() => setShowNewChatPicker(false)} aria-label="Close session picker" className="icon-btn w-8 h-8">
                <Icon name="close" className="text-title-md" />
              </button>
            </header>

            <button
              type="button"
              className="p-3 rounded-lg border border-dashed border-light-primary/60 text-light-primary font-label text-label-md flex items-center justify-center gap-2 tap-feedback hover:bg-light-primary/10"
              onClick={() => handleStartNewSessionWithIdea(undefined)}
            >
              <Icon name="chat" />
              Start with a blank session
            </button>

            <span className="font-mono text-[11px] text-light-on-surface-variant uppercase text-center">
              Or choose an existing idea
            </span>

            {/* 4 Category Filter Tabs */}
            <div className="grid grid-cols-4 p-1 rounded-full bg-light-surface-container dark:bg-dark-surface-container gap-1">
              {(['seed', 'sprouting', 'scripted', 'posted'] as Status[]).map((st) => {
                const count = ideas.filter((i) => i.status === st).length
                const labels: Record<Status, string> = { seed: 'Idea', sprouting: 'Drafting', scripted: 'Draft ready', posted: 'Published' }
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
                    <button type="button"
                      key={idea.id}
                      className="p-2.5 rounded-lg border border-light-outline-variant/60 bg-light-surface-container-low hover:border-light-primary cursor-pointer flex flex-col gap-0.5 text-left"
                      onClick={() => handleStartNewSessionWithIdea(idea)}
                    >
                      <h4 className="font-title text-title-md">{idea.title}</h4>
                      <p className="font-body text-[12px] text-light-on-surface-variant line-clamp-1">{idea.note}</p>
                    </button>
                  ))
              )}
            </div>
          </div>
        </Modal>
      )}
    </>
  )
}
