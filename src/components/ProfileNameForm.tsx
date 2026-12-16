import { useState } from 'react'

export function ProfileNameForm({ name, onSave }: { name: string; onSave: (name: string) => Promise<void> }) {
  const [value, setValue] = useState(name)
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState('')
  return <form className="loam-name-form" onSubmit={async (event) => {
    event.preventDefault()
    const trimmed = value.trim()
    if (pending || !trimmed || trimmed.length > 60) return
    setPending(true)
    setMessage('')
    try {
      await onSave(trimmed)
      setValue(trimmed)
      setMessage('Display name saved.')
    } catch {
      setMessage('Could not save your name. Check your connection and browser storage, then try again.')
    } finally {
      setPending(false)
    }
  }}>
    <label>Display name
      <input aria-label="Display name" name="displayName" autoComplete="nickname" value={value}
        onChange={(event) => setValue(event.target.value)} maxLength={60} required pattern=".*\S.*" disabled={pending} />
    </label>
    <button type="submit" className="loam-primary-button" disabled={pending || !value.trim()}>{pending ? 'Saving…' : 'Save name'}</button>
    {message && <p role="status">{message}</p>}
  </form>
}
