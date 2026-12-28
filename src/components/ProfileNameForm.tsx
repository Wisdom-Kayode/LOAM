import { useRef, useState } from 'react'
import { useFormDraft } from '../lib/useFormDraft'

export function ProfileNameForm({ name, draftKey, onSave }: { name: string; draftKey: string; onSave: (name: string) => Promise<void> }) {
  const { value, edit, finish, unavailable } = useFormDraft(draftKey, name)
  const [pending, setPending] = useState(false)
  const saving = useRef(false)
  const [message, setMessage] = useState('')
  return <form className="loam-name-form" onSubmit={async (event) => {
    event.preventDefault()
    const trimmed = value.trim()
    if (saving.current || !trimmed || trimmed.length > 60) return
    saving.current = true
    setPending(true)
    setMessage('')
    try {
      await onSave(trimmed)
      finish(trimmed)
      setMessage('Display name saved.')
    } catch {
      setMessage('Could not save your name. Check your connection and browser storage, then try again.')
    } finally {
      saving.current = false
      setPending(false)
    }
  }}>
    <label>Display name
      <input aria-label="Display name" name="displayName" autoComplete="nickname" value={value}
        onChange={(event) => edit(event.target.value)} maxLength={60} required pattern=".*\S.*" disabled={pending} />
    </label>
    <button type="submit" className="loam-primary-button" disabled={pending || !value.trim()}>{pending ? 'Saving…' : 'Save name'}</button>
    {message && <p role="status">{message}</p>}
    {unavailable && <p role="alert">This browser could not keep your draft. Save your name before leaving.</p>}
  </form>
}
