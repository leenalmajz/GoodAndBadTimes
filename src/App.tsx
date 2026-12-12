import { useAuthActions } from '@convex-dev/auth/react'
import { Authenticated, AuthLoading, Unauthenticated, useQuery } from 'convex/react'
import { api } from '../convex/_generated/api'
import { CheckIn } from './components/CheckIn'
import { SignIn } from './components/SignIn'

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
        <Header />
        <CheckIn />
      </Authenticated>
    </>
  )
}

function Header() {
  const me = useQuery(api.users.me)
  const { signOut } = useAuthActions()
  return (
    <header className="app-header">
      <span className="app-title">Good &amp; Bad Times</span>
      <span className="header-user">
        {me?.username && <span className="muted">{me.username}</span>}
        <button type="button" className="link-button" onClick={() => void signOut()}>
          Sign out
        </button>
      </span>
    </header>
  )
}

export default App
