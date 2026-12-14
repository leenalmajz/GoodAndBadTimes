import { useMutation, useQuery } from 'convex/react'
import { useState } from 'react'
import { api } from '../../convex/_generated/api'
import { moodLabel } from '../emotions'
import { MoodPortrait } from './MoodPortrait'

const time = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

/** Shown to a buddy while someone they support has an active alert. */
export function BuddyAlerts({ floating = false }: { floating?: boolean }) {
  const alerts = useQuery(api.sos.forMe)
  const acknowledge = useMutation(api.sos.acknowledge)
  const [open, setOpen] = useState<string | null>(null)
  if (!alerts || alerts.length === 0) return null

  return (
    <div className={`buddy-alerts${floating ? ' floating' : ''}`}>
      {alerts.map((a) => (
        <section key={a.alertId} className="card alert-card" role="alert">
          <h2>💜 {a.username} needs you now</h2>
          <p className="small">They held their corn at {time(a.lastSentAt)}. Call or text them, or go to them if you can.</p>
          {a.acknowledgedByMe ? (
            <p className="small">
              <strong>✓ You told {a.username} you're on it.</strong>
            </p>
          ) : (
            <>
              {a.acknowledgedByName && <p className="small muted">{a.acknowledgedByName} is already on it.</p>}
              <button type="button" className="primary" onClick={() => void acknowledge({ alertId: a.alertId })}>
                I'm on it
              </button>
            </>
          )}
          {a.showsCheckIns && (
            <button type="button" className="link-button" onClick={() => setOpen(open === a.alertId ? null : a.alertId)}>
              {open === a.alertId ? 'Hide' : 'See'} their recent check-ins ({a.logs.length})
            </button>
          )}
          {a.showsCheckIns && open === a.alertId && (
            <>
              {a.logs.length === 0 ? (
                <p className="muted small">No check-ins in the last 2 days.</p>
              ) : (
                <ul className="recent">
                  {a.logs.map((log) => (
                    <li key={log._id}>
                      <MoodPortrait character={a.character} score={log.score} size={40} />
                      <div>
                        <div className="recent-top">
                          <strong>{moodLabel(log.score)}</strong>
                          <span className="muted small">
                            {new Date(log._creationTime).toLocaleString([], {
                              weekday: 'short',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                        {log.emotions.length > 0 && <div className="muted small">{log.emotions.join(' · ')}</div>}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              <p className="muted small">You can see these until {time(a.expiresAt)}.</p>
            </>
          )}
        </section>
      ))}
    </div>
  )
}
