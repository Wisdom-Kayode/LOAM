import { useRef, useState } from 'react'
import { LoamLogo } from '../components/LoamLogo'
import { supabase } from '../lib/supabase'

export function PasswordRecoveryScreen({ dark, onFinish }: { dark: boolean; onFinish: () => void }) {
  const [pending, setPending] = useState(false)
  const saving = useRef(false)
  const [error, setError] = useState('')

  return (
    <main className="loam-entry">
      <LoamLogo dark={dark} className="h-9 w-fit" />
      <section className="loam-entry-panel">
        <h1>Choose a new password</h1>
        <form onSubmit={async (event) => {
          event.preventDefault()
          if (!supabase || saving.current) return
          const password = String(new FormData(event.currentTarget).get('password'))
          saving.current = true
          setPending(true)
          setError('')
          try {
            const result = await supabase.auth.updateUser({ password })
            if (result.error) throw result.error
            onFinish()
          } catch {
            setError('Could not update your password. Try a different password or request a new reset link.')
          } finally {
            saving.current = false
            setPending(false)
          }
        }}>
          <label>New password
            <input name="password" type="password" autoComplete="new-password" minLength={10} required />
          </label>
          <p className="loam-muted">Use at least 10 characters.</p>
          <button type="submit" className="loam-primary-button" disabled={pending}>{pending ? 'Saving…' : 'Save password'}</button>
          {error && <p role="alert">{error}</p>}
        </form>
      </section>
    </main>
  )
}
