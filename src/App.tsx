import { Authenticated, AuthLoading, Unauthenticated, useQuery } from 'convex/react'
import { useState } from 'react'
import { api } from '../convex/_generated/api'
import { BuddyAlerts } from './components/BuddyAlerts'
import { Buddies } from './components/Buddies'
import { CheckIn } from './components/CheckIn'
import { CornButton } from './components/CornButton'
import { SignIn } from './components/SignIn'

type View = 'home' | 'buddies'

function App() {
  return (
    <>
      <AuthLoading>
        <div className="screen center muted">Loading…</div>
      </AuthLoading>
      <Unauthenticated>
        <SignIn />
      </Unauthenticated>
      <Authenticated>
        <SignedIn />
      </Authenticated>
    </>
  )
}

function SignedIn() {
  const [view, setView] = useState<View>('home')
  const overview = useQuery(api.buddies.overview)
  const pendingRequests = overview?.supporting.filter((l) => l.status === 'pending').length ?? 0

  const go = (next: View) => {
    setView(next)
    window.scrollTo({ top: 0 })
  }

  return (
    <>
      <header className="app-header">
        <button type="button" className="app-title" onClick={() => go('home')}>
          Good &amp; Bad Times
        </button>
        <span className="header-actions">
          <button type="button" className="link-button buddies-link" onClick={() => go('buddies')}>
            Buddies
            {pendingRequests > 0 && <span className="badge" aria-label={`${pendingRequests} new requests`}>{pendingRequests}</span>}
          </button>
          <CornButton onOpenBuddies={() => go('buddies')} />
        </span>
      </header>
      <BuddyAlerts />
      {view === 'home' ? <CheckIn /> : <Buddies onBack={() => go('home')} />}
    </>
  )
}

export default App
