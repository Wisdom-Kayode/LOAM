import { Component, type ReactNode } from 'react'
import { resetFailedImport } from '../lib/loadScreen'
import { reportFailure } from '../lib/recovery'
import { finishLaunch } from '../SplashScreen'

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
    finishLaunch()
    reportFailure(this.props.section ?? this.props.resetKey ?? 'app', error)
  }
  componentDidUpdate(previous: Readonly<{ children: ReactNode; resetKey?: string }>) {
    if (previous.resetKey !== this.props.resetKey && this.state.failed) this.setState({ failed: false })
  }
  render() {
    if (!this.state.failed) return this.props.children
    return <section className="loam-tile loam-recovery" data-failed={this.props.section} role="alert">
      <h2>This part of your studio could not open.</h2>
      <p>{navigator.onLine ? 'Try again. If the problem continues, copy any unsaved changes before reloading.' : 'This section could not open offline. Reconnect and try again.'}</p>
      <button type="button" className="loam-inverse-button" onClick={() => this.setState({ failed: false })}>Try again</button>
      {this.props.onClose && <button type="button" className="loam-text-button" onClick={this.props.onClose}>Close editor</button>}
      <button type="button" className="loam-text-button" onClick={() => window.location.reload()}>Reload app</button>
    </section>
  }
}
