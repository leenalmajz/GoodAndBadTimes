import { Component, type ReactNode } from 'react'
import { CornIcon } from './CornIcon'

/**
 * When something breaks, show this instead of a blank page. Around each screen, so the header and its SOS corn stay.
 * `quiet`: show nothing at all (for pop-ups).
 */
export class ErrorBoundary extends Component<{ quiet?: boolean; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    if (this.props.quiet) return null
    return (
      <main className="screen checkin">
        <section className="card center-text" role="alert">
          <CornIcon size={64} />
          <h1>Something went wrong</h1>
          <p className="muted">It's not you. Loading the app again usually fixes it.</p>
          <button type="button" className="primary" onClick={() => window.location.reload()}>
            Load again
          </button>
        </section>
        <a className="crisis-link" href="https://findahelpline.com" target="_blank" rel="noreferrer">
          In danger? Find a crisis line near you →
        </a>
      </main>
    )
  }
}
