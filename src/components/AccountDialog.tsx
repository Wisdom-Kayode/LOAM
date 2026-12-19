import { useRef, useState } from 'react'
import { LogOut, Trash2, UserRound, X } from 'lucide-react'
import { Modal } from './Modal'

export function AccountDialog({ mode, name, onClose, onConfirmDelete, onSignOut, onSwitchAccount, onDelete }: {
  mode: 'actions' | 'delete'
  name: string
  onClose: () => void
  onConfirmDelete: () => void
  onSignOut: () => Promise<void>
  onSwitchAccount: () => Promise<void>
  onDelete?: () => Promise<boolean>
}) {
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)
  const [error, setError] = useState('')
  const close = () => { if (!pending.current) onClose() }
  const perform = async (action: () => Promise<void>, failure: string) => {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setError('')
    try { await action() }
    catch { setError(failure) }
    finally { pending.current = false; setBusy(false) }
  }

  if (mode === 'delete' && onDelete) {
    return <Modal label="Delete your account" className="loam-modal loam-account-dialog" onClose={close}>
      <h2>Delete your account?</h2>
      <p>Are you sure? Your LOAM account and saved work will be permanently deleted.</p>
      {error && <p role="alert">{error}</p>}
      <div className="loam-account-actions">
        <button type="button" className="loam-inverse-button" autoFocus disabled={busy} onClick={close}>Cancel</button>
        <button type="button" className="loam-inverse-button loam-account-danger" disabled={busy} onClick={() => {
          void perform(async () => { if (!await onDelete()) throw Error('Deletion failed') }, 'Could not delete your account. Try again in a minute.')
        }}>{busy ? 'Deleting…' : 'Delete account'}</button>
      </div>
    </Modal>
  }

  return <Modal label="Account actions" className="loam-modal loam-account-dialog loam-account-menu" onClose={close}>
    <header className="loam-screen-header">
      <h2>{name || 'Your account'}</h2>
      <button type="button" className="loam-icon-button" aria-label="Close account actions" disabled={busy} onClick={close}><X size={19} aria-hidden="true" /></button>
    </header>
    {error && <p role="alert">{error}</p>}
    <div className="loam-account-menu-list" aria-busy={busy}>
      <button type="button" disabled={busy} onClick={() => void perform(onSwitchAccount, 'Could not switch accounts. Try again.')}>
        <UserRound size={18} aria-hidden="true" /> Switch account
      </button>
      <button type="button" disabled={busy} onClick={() => void perform(onSignOut, 'Could not sign out. Try again.')}>
        <LogOut size={18} aria-hidden="true" /> Sign out
      </button>
      {onDelete && <button type="button" disabled={busy} onClick={onConfirmDelete}>
        <Trash2 size={18} aria-hidden="true" /> Delete account
      </button>}
    </div>
  </Modal>
}
