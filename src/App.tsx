import { useQuery } from 'convex/react'
import { api } from '../convex/_generated/api'

function App() {
  const backend = useQuery(api.health.ping)

  return (
    <main style={{ fontFamily: 'system-ui', padding: 24, textAlign: 'center' }}>
      <h1>Good and Bad Times</h1>
      <p>Setup complete. The mood check-in comes next.</p>
      <p style={{ color: '#888', fontSize: 14 }}>
        Backend: {backend === undefined ? 'connecting…' : backend}
      </p>
    </main>
  )
}

export default App
