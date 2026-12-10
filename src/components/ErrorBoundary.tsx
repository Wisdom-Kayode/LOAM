import { Component, type ReactNode } from 'react'

export class ErrorBoundary extends Component<{ children: ReactNode; resetKey?: string }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch() {
    // Do not log component props, workspace text, or authentication details.
    console.error('LOAM could not render a section.')
  }
  componentDidUpdate(previous: Readonly<{ children: ReactNode; resetKey?: string }>) {
    if (previous.resetKey !== this.props.resetKey && this.state.failed) this.setState({ failed: false })
  }
  render() {
    if (this.state.failed) return <section className="loam-tile" role="alert">
      <h2>This part of your studio could not open.</h2>
      <p>Your saved work is still on this device. Try again, or reload if the problem continues.</p>
      <button type="button" className="loam-inverse-button" onClick={() => this.setState({ failed: false })}>Try again</button>
      <button type="button" className="loam-text-button" onClick={() => window.location.reload()}>Reload app</button>
    </section>
    return this.props.children
  }
}
