import { useMutation, useQuery } from 'convex/react'
import { Check, Gift, Mail, Mic, Pencil, Plus } from 'lucide-react'
import { type FormEvent, useState } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { WEEKLY_GOAL_KERNELS } from '../../convex/boardSquares'
import { errorText } from '../lib/errorText'
import { tzOffset } from '../lib/tzOffset'
import { useToday } from '../lib/useToday'
import { GoalEditor, TimesPicker } from './GoalEditor'
import { Kernel } from './Kernel'

const MAX_OWN = 5
const VIA = { gift: 'a gift', voice: 'a voice message', postcard: 'a postcard' } as const

/** The screens that count as supporting a buddy. */
export type SupportScreen = 'send-gift' | 'voice-message' | 'write-postcard'
const SUPPORT = [
  { screen: 'send-gift', label: 'Gift', Icon: Gift },
  { screen: 'voice-message', label: 'Voice', Icon: Mic },
  { screen: 'write-postcard', label: 'Postcard', Icon: Mail },
] as const

/** A circle that fills up as a weekly goal gets done, with a tick at the end. */
function Ring({ count, target, done }: { count: number; target: number; done: boolean }) {
  const share = done ? 1 : Math.min(1, count / target)
  return (
    <span className="week-ring" data-done={done} aria-hidden="true">
      <svg viewBox="0 0 36 36">
        <circle cx="18" cy="18" r="15" />
        {share > 0 && <circle className="week-ring-fill" cx="18" cy="18" r="15" pathLength="1" strokeDasharray={`${share} 1`} />}
      </svg>
      {done && <Check size={17} strokeWidth={3} />}
    </span>
  )
}

/**
 * This week's goals (Monday to Sunday): "Support a buddy", which ticks itself when a gift, voice
 * message or postcard is sent, and up to five of my own, each so many times a week. They're done
 * by putting them on today's list and ticking them there.
 */
export function WeeklyGoals({
  onSupport,
  setup = false,
}: {
  onSupport: (screen: SupportScreen) => void
  /** The first time: only writing them, today's list comes next. */
  setup?: boolean
}) {
  const offset = tzOffset()
  const todayArgs = useToday()
  const week = useQuery(api.weeklyGoals.week, todayArgs)
  const today = useQuery(api.goals.today, todayArgs)
  const add = useMutation(api.weeklyGoals.add)
  const update = useMutation(api.weeklyGoals.edit)
  const remove = useMutation(api.weeklyGoals.remove)
  const forgetSaved = useMutation(api.weeklyGoals.forgetSaved)
  const addFromWeek = useMutation(api.goals.addFromWeek)
  const [text, setText] = useState('')
  const [times, setTimes] = useState(1)
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState(false)
  // While editing: the goal whose words are open.
  const [changing, setChanging] = useState<Id<'weeklyGoals'> | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  if (!week) return null
  const supported = week.support.via
  const room = week.goals.length < MAX_OWN
  // None of my own yet: the ways to add one are open.
  const formOpen = room && (adding || week.goals.length === 0)
  const edit = editing && week.goals.length > 0

  const run = async (action: () => Promise<unknown>) => {
    setError('')
    setBusy(true)
    try {
      await action()
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  /** A change from the editor: it closes once it worked. */
  const change = (action: () => Promise<unknown>) =>
    run(async () => {
      await action()
      setChanging(null)
    })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!text.trim()) return
    void run(async () => {
      await add({ text, times, tzOffset: offset })
      setText('')
      setTimes(1)
      setAdding(false)
    })
  }

  return (
    <section className="card goals-card">
      <div className="goals-head">
        <h2>This week</h2>
        <span className="goals-count">
          {WEEKLY_GOAL_KERNELS} <Kernel size={13} label="kernels" /> each
        </span>
        {week.goals.length > 0 && (
          <button type="button" className="link-button goals-edit" onClick={() => {
              setEditing(!edit)
              setChanging(null)
            }}>
            {edit ? 'Done' : 'Edit'}
          </button>
        )}
      </div>

      <ul className="week-list">
        {week.goals.map((g) => {
          if (edit && changing === g._id) {
            return (
              <li key={g._id} className="week-changing">
                <GoalEditor
                  text={g.text}
                  times={g.target}
                  busy={busy}
                  onSave={(text, times) => void change(() => update({ goalId: g._id, text, times }))}
                  onDelete={() => void change(() => remove({ goalId: g._id }))}
                  onClose={() => setChanging(null)}
                />
              </li>
            )
          }
          const line = (
            <>
              <Ring count={g.count} target={g.target} done={g.done} />
              <span className="week-text">
                {g.text}
                <span className="week-sub">
                  {g.done ? 'Done this week' : `${g.count} of ${g.target} ${g.target === 1 ? 'time' : 'times'}`}
                </span>
              </span>
            </>
          )
          return edit ? (
            <li key={g._id}>
              <button
                type="button"
                className="week-goal"
                aria-label={`Change “${g.text}”`}
                onClick={() => setChanging(g._id)}
              >
                {line}
                <Pencil className="goal-pencil" size={18} aria-hidden="true" />
              </button>
            </li>
          ) : (
            <li key={g._id} className="week-goal">
              {line}
              {!setup && today?.fromWeek.some((w) => w._id === g._id) && (
                <button
                  type="button"
                  className="week-today"
                  aria-label={`Add “${g.text}” to today`}
                  disabled={busy}
                  onClick={() => void run(() => addFromWeek({ weeklyGoalId: g._id, tzOffset: offset }))}
                >
                  <Plus size={15} strokeWidth={2.6} aria-hidden="true" /> Today
                </button>
              )}
            </li>
          )
        })}
        <li>
          <div className="week-goal">
            <Ring count={0} target={1} done={supported !== null} />
            <span className="week-text">
              Support a buddy
              <span className="week-sub">{supported ? `You sent ${VIA[supported]}` : 'Send one of these'}</span>
            </span>
          </div>
          {!supported && (
            <div className="week-support">
              {SUPPORT.map(({ screen, label, Icon }) => (
                <button key={screen} type="button" onClick={() => onSupport(screen)}>
                  <Icon size={18} aria-hidden="true" />
                  {label}
                </button>
              ))}
            </div>
          )}
        </li>
      </ul>

      {formOpen ? (
        <div className="goal-panel">
          <form className="goal-form" onSubmit={submit}>
            <input
              type="text"
              value={text}
              maxLength={80}
              autoFocus={adding}
              onChange={(e) => setText(e.target.value)}
              placeholder="For example: do sport"
              aria-label="New weekly goal"
            />
            <TimesPicker times={times} onChange={setTimes} />
            <button type="submit" className="goal-add-button" disabled={busy || !text.trim()}>
              Add goal
            </button>
          </form>

          {week.saved.length > 0 && (
            <div className="saved-goals">
              <p className="muted small">Used before</p>
              <ul>
                {week.saved.map((s) => (
                  <li key={s.text} className="saved-goal">
                    <button
                      type="button"
                      className="chip"
                      disabled={busy}
                      onClick={() => {
                        setAdding(true)
                        void run(() => add({ text: s.text, times: s.target, tzOffset: offset }))
                      }}
                    >
                      + {s.text}
                      {s.target > 1 && <span className="chip-times"> {s.target}×</span>}
                    </button>
                    <button
                      type="button"
                      className="saved-goal-forget"
                      aria-label={`Stop suggesting “${s.text}”`}
                      onClick={() => void run(() => forgetSaved({ text: s.text }))}
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {week.goals.length > 0 && (
            <div className="goal-panel-actions">
              <button type="button" className="link-button" onClick={() => setAdding(false)}>
                Close
              </button>
            </div>
          )}
        </div>
      ) : (
        room && (
          <button type="button" className="goal-new" onClick={() => setAdding(true)}>
            <Plus size={18} aria-hidden="true" /> Add a weekly goal
          </button>
        )
      )}
      {error && <p className="error small">{error}</p>}
    </section>
  )
}
