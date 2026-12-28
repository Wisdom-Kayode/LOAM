import { useState } from 'react'

// For non-secret fields only. Scope each key to its account and form.
export function useFormDraft(key: string, initial: string) {
  const [value, setValue] = useState(() => {
    try { return sessionStorage.getItem(key) ?? initial }
    catch { return initial }
  })
  const [unavailable, setUnavailable] = useState(false)
  function edit(next: string) {
    setValue(next)
    try { sessionStorage.setItem(key, next); setUnavailable(false) }
    catch { setUnavailable(true) }
  }
  function finish(next: string) {
    setValue(next)
    try { sessionStorage.removeItem(key); setUnavailable(false) }
    catch { /* The submitted value has already been saved. */ }
  }
  return { value, edit, finish, unavailable }
}
