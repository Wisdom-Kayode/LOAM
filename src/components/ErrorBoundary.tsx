import { Component, type ReactNode } from 'react'
import { resetFailedImport } from '../lib/loadScreen'
import { reportFailure } from '../lib/recovery'
import { updateLaunch } from '../SplashScreen'

export class ErrorBoundary extends Component<{
  children: ReactNode
  resetKey?: string
  section?: 'assistant' | 'editor'
  onClose?: () => void
}, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch(error: Error) {
    resetFailedImport(error)
    if (!this.props.section && !this.props.resetKey) updateLaunch(false)
    reportFailure(this.props.section ?? this.props.resetKey ?? 'app', error)
  }
  componentDidUpdate(previous: Readonly<{ children: ReactNode; resetKey?: string }>) {
    if (previous.resetKey !== this.props.resetKey && this.state.failed) this.setState({ failed: false })
  }
  render() {
    if (!this.state.failed) return this.props.children
    return <section className="loam-tile loam-recovery" data-failed={this.props.section} role="alert">
      <h2>{this.props.section === 'editor' ? 'Couldn’t open the idea editor' : 'This part of your studio could not open.'}</h2>
      <p>{this.props.section === 'editor' ? 'Try again first. Reloading may lose unsaved changes.' : navigator.onLine ? 'Try again. If the problem continues, copy any unsaved changes before reloading.' : 'This section could not open offline. Reconnect and try again.'}</p>
      <button type="button" className="loam-inverse-button" onClick={() => this.setState({ failed: false })}>Try again</button>
      <div className="loam-recovery-actions">
        {this.props.onClose && <button type="button" className="loam-action-chip" onClick={this.props.onClose}>Close editor</button>}
        <button type="button" className="loam-action-chip" onClick={() => window.location.reload()}>Reload app</button>
      </div>
    </section>
  }
}
