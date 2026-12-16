import { writeVerified } from '../lib/recovery'
import { Skeleton } from '../components/Skeleton'
import { useConnectivity } from '../lib/connectivity'
import { Modal } from '../components/Modal'
import { Icon } from '../components/Icon'
import { requestAi } from '../lib/ai'
import { useEffect, useRef, useState } from 'react'
import type {
ChatMessage,
ChatSession,
Idea,
Status
} from '../types'


export function ClaudeScreen({
  onSignIn,
  draftStorageKey,
  contextIdea,
  aiName,
  aiAvailable,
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
    // Only include this conversation. Never truncate the user's latest request.
    const history = activeSession.messages.slice(-8)
      .map((message) => (message.sender === 'user' ? 'User: ' : 'Assistant: ') + message.text)
      .join('\n')
    const title = activeSession.ideaTitle ? 'Idea title: ' + activeSession.ideaTitle + '\n' : ''
    const remaining = 4000 - text.length - title.length - '\nRequest: '.length
    const input = remaining < 0 ? text : title + (remaining && history ? history.slice(-remaining) : '') + '\nRequest: ' + text
    try {
      const reply = await requestAi('brainstorm', input, request.current.signal)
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
      <section className="loam-tile"><p>Sign in to use the AI helper. You can write scripts in the idea editor.</p><button type="button" className="loam-inverse-button" onClick={onSignIn}>Go to sign in</button></section>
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

          {activeSession.messages.length === 0 && <p className="loam-muted">Describe the idea you want to develop.</p>}
          {/* Messages */}
          <div className="flex flex-col gap-3">
            {activeSession.messages.map((msg) =>
              msg.sender === 'user' ? (
                <div key={msg.id} className="loam-feature loam-chat-user text-body-md self-end">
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

                  <p className="font-body text-body-md whitespace-pre-wrap">{msg.text}</p>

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
                          void navigator.clipboard.writeText([msg.text, msg.hook, ...msg.shotList ?? []].filter(Boolean).join('\n\n')).catch(() => setError('Could not copy the response.'))
                        }
                      }}
                    >
                      Copy response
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

          {pending && <div role="status" aria-label="Writing a response" className="loam-ai-loading"><Skeleton /><Skeleton /><span>{slow ? 'Your connection or the assistant is taking longer than usual. Your message is still here.' : 'Writing a response...'}</span></div>}
          {error && <div role="alert"><p>{error}</p><button type="button" className="loam-inverse-button" disabled={pending || !online} onClick={handleSendMessage}>Try again</button></div>}
          {draftError && <p role="alert">Cannot save this message locally. Copy your text before leaving.</p>}
          {/* Composer */}
          <div className="composer-bar sticky bottom-24">
            <input
              type="text"
              aria-label="Message"
              placeholder={`Ask ${aiName}...`}
              maxLength={4000}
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
            <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
              PAST SESSIONS ({sessions.length})
            </span>

            {!sessions.length && <p className="loam-muted">No conversations yet. Start a new session to ask about an idea.</p>}
            {sessions.map((session) => (
              <button type="button"
                key={session.id}
                className="card card-elevated p-3.5 flex flex-col gap-1 cursor-pointer tap-feedback hover:border-light-primary w-full text-left"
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
