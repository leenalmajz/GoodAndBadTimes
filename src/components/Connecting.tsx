import { useEffect, useState } from 'react'

/** While the app connects. When it takes long there's probably no internet: say so, and what still works. */
export function Connecting() {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), 7000)
    return () => window.clearTimeout(timer)
  }, [])

  if (!slow) return <div className="screen center muted">Loading…</div>
  return (
    <main className="screen center">
      <section className="card center-text" role="status">
        <h1>No connection yet</h1>
        <p>Purple Corn opens by itself as soon as there's internet.</p>
        <p className="muted">
          If you need someone now, call a person you trust. If you're in danger, call your local emergency number.
        </p>
      </section>
    </main>
  )
}
