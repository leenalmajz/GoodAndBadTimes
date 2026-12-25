import { useMutation, useQuery } from 'convex/react'
import { Settings as SettingsIcon, UserPlus, Users } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { type StudyMode, type StudyPlan, lengthOf, nextPart } from '../../convex/studyValidators'
import { chime, setAmbience, setVolume, stopAmbience } from '../lib/ambience'
import { SeatPicker, type StudyRoomName, StudyScene, type StudyView } from './study/Scenes'
import { isOnTheRight } from './study/seats'
import { Sheet, type Table, TogetherSheet } from './study/Together'

/*
 * The study room: a pomodoro timer in a library or a café, seen from three places: me at my desk, the seat across,
 * and the whole room. On my own the timer lives on this phone; with a buddy it's the table's (convex/study.ts).
 */

type Settings = StudyPlan & {
  room: StudyRoomName
  view: StudyView
  /** Where I sit (study/seats.ts). */
  seat: number
  /** Go from view to view by itself while the timer runs. */
  tour: boolean
  night: boolean
  rain: boolean
  lamps: boolean
  sound: boolean
  volume: number
  chime: boolean
}

type Timer = { mode: StudyMode; round: number; endsAt: number | null; left: number | null }

const DEFAULTS: Settings = {
  room: 'library',
  view: 'me',
  seat: 0,
  tour: false,
  night: true,
  rain: true,
  lamps: true,
  sound: false,
  volume: 0.5,
  focus: 25,
  short: 5,
  long: 15,
  rounds: 4,
  autoStart: false,
  chime: true,
}
const NEW_TIMER: Timer = { mode: 'focus', round: 1, endsAt: null, left: null }
const SETTINGS_KEY = 'purple-corn-study'
const TIMER_KEY = 'purple-corn-study-timer'
const TOUR_MS = 45_000
/** Asking the server for the next part again, when the first try didn't count. */
const ASK_AGAIN_MS = 2000

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback
  } catch {
    return fallback
  }
}

const ROOM_NAMES: Record<StudyRoomName, string> = { library: 'The library', cafe: 'The café' }
const VIEWS: StudyView[] = ['me', 'across', 'room']
const MODES: { id: StudyMode; label: string }[] = [
  { id: 'focus', label: 'Focus' },
  { id: 'short', label: 'Short break' },
  { id: 'long', label: 'Long break' },
]

const fmt = (sec: number) => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`

export function StudyRoom({ onBack }: { onBack: () => void }) {
  const me = useQuery(api.users.me)
  const [settings, setSettings] = useState<Settings>(() => load(SETTINGS_KEY, DEFAULTS))
  const [own, setOwn] = useState<Timer>(() => load(TIMER_KEY, NEW_TIMER))
  const [now, setNow] = useState(() => Date.now())
  const [sheet, setSheet] = useState<'settings' | 'together' | null>(null)
  const [notice, setNotice] = useState('')
  // Choosing a seat: when I come in, unless my timer is already going, and with the button.
  const [picking, setPicking] = useState<'arriving' | 'changing' | null>(() =>
    own.left === null && (own.endsAt === null || own.endsAt <= Date.now()) ? 'arriving' : null,
  )

  const set = (patch: Partial<Settings>) => setSettings((s) => ({ ...s, ...patch }))
  useEffect(() => localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)), [settings])
  useEffect(() => localStorage.setItem(TIMER_KEY, JSON.stringify(own)), [own])

  // ---- the table I share with a buddy, if any ----
  const found = useQuery(api.study.mine)
  const table: Table | null = found && found.closesAt > now ? found : null
  const invite = useMutation(api.study.invite)
  const leave = useMutation(api.study.leave)
  const control = useMutation(api.study.control)
  const advance = useMutation(api.study.advance)
  const arrange = useMutation(api.study.arrange)
  const lost = () => setNotice("That didn't work. Check your connection and try again.")

  // Sitting down and getting up. The timer comes along both ways.
  const last = useRef<Table | null>(null)
  const leaving = useRef(false)
  useEffect(() => {
    const before = last.current
    if (table) {
      last.current = table
      if (!before) setOwn(NEW_TIMER)
      if (table.together && before && !before.together) setNotice(`${table.buddy.username} sat down 💜`)
      return
    }
    if (!before || found === undefined) return
    last.current = null
    setOwn({ mode: before.mode, round: before.round, endsAt: before.endsAt, left: before.left })
    setSettings((s) => ({ ...s, ...before.plan, room: before.room, seat: before.seat }))
    if (!leaving.current) {
      setNotice(
        before.together
          ? `${before.buddy.username} left the table. Your timer goes on.`
          : `${before.buddy.username} can't join now. Your timer goes on.`,
      )
    }
    leaving.current = false
  }, [table, found])
  useEffect(() => {
    if (!notice) return
    const id = window.setTimeout(() => setNotice(''), 6000)
    return () => window.clearTimeout(id)
  }, [notice])

  // ---- the timer: counts down to a moment, so it stays right when the phone sleeps ----
  const timer: Timer = table ?? own
  const plan: StudyPlan = table?.plan ?? settings
  const room = table?.room ?? settings.room
  const seat = table?.seat ?? settings.seat
  // A table with a buddy has my seat already.
  const choosing = picking === 'changing' || (picking === 'arriving' && !table)
  const full = lengthOf(plan, timer.mode)
  const running = timer.endsAt !== null
  const left = timer.endsAt !== null ? Math.max(0, Math.ceil((timer.endsAt - now) / 1000)) : (timer.left ?? full)
  const focus = timer.mode === 'focus'

  const tableId = table?._id
  const { endsAt, mode, round } = timer
  const { focus: focusMin, short, long, rounds, autoStart } = plan
  const { chime: chimeOn, volume } = settings
  const rung = useRef<number | null>(null)
  const askedAt = useRef(0)
  useEffect(() => {
    if (endsAt === null) return
    const tick = () => {
      const t = Date.now()
      setNow(t)
      if (t < endsAt) return
      // Time's up. Only once for each part, and quietly when it ended while the app was closed.
      if (rung.current !== endsAt) {
        rung.current = endsAt
        if (chimeOn && t - endsAt < 60_000) chime(volume)
        navigator.vibrate?.(200)
      }
      if (tableId) {
        if (t - askedAt.current < ASK_AGAIN_MS) return
        askedAt.current = t
        void advance({ tableId, endsAt }).catch(() => {})
        return
      }
      const lengths = { focus: focusMin, short, long, rounds, autoStart }
      const next = nextPart({ mode, round }, lengths)
      setOwn({ ...next, endsAt: autoStart ? t + lengthOf(lengths, next.mode) * 1000 : null, left: null })
    }
    tick()
    const id = window.setInterval(tick, 250)
    return () => clearInterval(id)
  }, [endsAt, mode, round, focusMin, short, long, rounds, autoStart, chimeOn, volume, tableId, advance])

  const startPause = () => {
    if (tableId) return void control({ tableId, action: running ? 'pause' : 'start' }).catch(lost)
    const t = Date.now()
    setNow(t)
    setOwn((x) => (x.endsAt !== null ? { ...x, endsAt: null, left } : { ...x, endsAt: t + left * 1000, left: null }))
  }
  const reset = (to = timer.mode) => {
    if (tableId) return void control({ tableId, action: 'reset', mode: to }).catch(lost)
    setOwn((x) => ({ ...x, mode: to, endsAt: null, left: null }))
  }
  const pickRoom = (to: StudyRoomName) => {
    set({ room: to })
    if (tableId) void arrange({ tableId, room: to }).catch(lost)
  }
  const pickSeat = (to: number) => {
    set({ seat: to, view: 'me' })
    setPicking(null)
    if (tableId) void arrange({ tableId, seat: to }).catch(lost)
  }
  const changePlan = (patch: Partial<StudyPlan>) => {
    set(patch)
    if (tableId) void arrange({ tableId, plan: { focus: focusMin, short, long, rounds, autoStart, ...patch } }).catch(lost)
  }
  const inviteBuddy = async (toId: Id<'users'>) => {
    const lengths = { focus: focusMin, short, long, rounds, autoStart }
    await invite({ toId, room, seat, plan: lengths, mode: own.mode, round: own.round, endsAt: own.endsAt, left: own.left })
    setPicking(null)
    set({ view: 'across' })
  }
  const leaveTable = () => {
    leaving.current = true
    setSheet(null)
    leave({}).catch(() => {
      leaving.current = false
      lost()
    })
  }

  useEffect(() => {
    if (!running) return
    const before = document.title
    document.title = `${fmt(left)} · ${focus ? 'Focus' : 'Break'}`
    return () => {
      document.title = before
    }
  }, [running, left, focus])

  // ---- sounds ----
  useEffect(() => {
    setAmbience(settings.sound && settings.rain)
  }, [settings.sound, settings.rain])
  useEffect(() => setVolume(settings.volume), [settings.volume])
  useEffect(() => stopAmbience, [])

  // ---- the three views ----
  const nextView = (v: StudyView) => VIEWS[(VIEWS.indexOf(v) + 1) % VIEWS.length]
  const touring = settings.tour && running
  useEffect(() => {
    if (!touring) return
    const id = window.setInterval(() => setSettings((s) => ({ ...s, view: nextView(s.view) })), TOUR_MS)
    return () => clearInterval(id)
  }, [touring, settings.view])

  const buddyName = table?.buddy.username
  const viewNames: Record<StudyView, string> = { me: 'You', across: table?.together && buddyName ? buddyName : 'Across', room: 'Room' }
  const status = focus
    ? `Round ${timer.round} of ${plan.rounds}`
    : timer.mode === 'long'
      ? 'Rest a while, you did well'
      : 'Stretch and sip some water'

  return (
    <main className="study" data-mode={focus ? 'focus' : 'break'} data-timer={!choosing && isOnTheRight(room, seat) ? 'left' : undefined}>
      {me && choosing && (
        <SeatPicker
          room={room}
          seat={seat}
          night={settings.night}
          rain={settings.rain}
          lamps={settings.lamps}
          me={picking === 'changing' ? me : null}
          buddy={table?.together ? table.buddy : null}
          onPick={pickSeat}
        />
      )}
      {me && !choosing && (
        <StudyScene
          room={room}
          view={settings.view}
          seat={seat}
          night={settings.night}
          rain={settings.rain}
          lamps={settings.lamps}
          me={me}
          buddy={table?.together ? table.buddy : null}
          clock={fmt(left)}
          label={MODES.find((m) => m.id === timer.mode)?.label ?? ''}
        />
      )}
      {/* Tapping the picture goes to the next view, like the buttons under it. */}
      {!choosing && <div className="study-tap" onClick={() => set({ view: nextView(settings.view) })} />}

      <header className="study-top">
        <button type="button" className="study-chip" onClick={onBack}>
          ← Goals
        </button>
        <div className="study-title">
          <h1>{ROOM_NAMES[room]}</h1>
          {table && <p>{table.together ? `With ${buddyName}` : `Waiting for ${buddyName}`}</p>}
        </div>
        <button type="button" className="study-chip round" aria-label="Focus together" aria-pressed={table !== null} onClick={() => setSheet('together')}>
          <Users size={20} aria-hidden="true" />
        </button>
        <button type="button" className="study-chip round" aria-label="Settings" onClick={() => setSheet('settings')}>
          <SettingsIcon size={20} aria-hidden="true" />
        </button>
      </header>

      <div className="study-controls">
        <div className="study-segment" role="group" aria-label="Room">
          {(['library', 'cafe'] as const).map((r) => (
            <button key={r} type="button" aria-pressed={room === r} onClick={() => pickRoom(r)}>
              {r === 'library' ? 'Library' : 'Café'}
            </button>
          ))}
        </div>
        {!choosing && (
          <button type="button" className="study-chip" onClick={() => setPicking('changing')}>
            Change seat
          </button>
        )}
        <Toggle on={settings.sound} label={settings.sound ? 'Sound on' : 'Sound off'} onClick={() => set({ sound: !settings.sound })} />
        <Toggle on={settings.night} label="Night" onClick={() => set({ night: !settings.night })} />
        <Toggle on={settings.rain} label="Rain" onClick={() => set({ rain: !settings.rain })} />
        <Toggle on={settings.lamps} label="Lamps" onClick={() => set({ lamps: !settings.lamps })} />
      </div>

      {notice && (
        <p className="study-notice" role="status">
          {notice}
        </p>
      )}
      {!choosing && settings.view === 'across' && !table && found !== undefined && !notice && (
        <button type="button" className="study-invite" onClick={() => setSheet('together')}>
          <UserPlus size={18} aria-hidden="true" /> Invite a buddy
        </button>
      )}

      <div className="study-bottom">
        {choosing ? (
          <div className="study-seat-question">
            <div>
              <h2>Where do you want to sit?</h2>
              <p>Swipe to see more seats</p>
            </div>
            {picking === 'changing' && (
              <button type="button" className="study-chip" onClick={() => setPicking(null)}>
                Cancel
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="study-segment study-views" role="group" aria-label="View">
              {VIEWS.map((v) => (
                <button key={v} type="button" aria-pressed={settings.view === v} onClick={() => set({ view: v })}>
                  {viewNames[v]}
                </button>
              ))}
            </div>
            <section className="study-timer" aria-label="Pomodoro timer">
              <div className="study-segment" role="group" aria-label="Timer">
                {MODES.map((m) => (
                  <button key={m.id} type="button" aria-pressed={timer.mode === m.id} onClick={() => reset(m.id)}>
                    {m.label}
                  </button>
                ))}
              </div>
              <div className="study-clock-row">
                <div className="study-clock" role="timer" aria-live="off">
                  {fmt(left)}
                </div>
                <div className="study-buttons">
                  <button type="button" className="study-start" onClick={startPause}>
                    {running ? 'Pause' : left < full ? 'Resume' : 'Start'}
                  </button>
                  <button type="button" className="study-reset" onClick={() => reset()}>
                    Reset
                  </button>
                </div>
              </div>
              <div className="study-status">
                <span className="study-dots" aria-hidden="true">
                  {Array.from({ length: plan.rounds }, (_, i) => i + 1).map((i) => (
                    <i key={i} className={i < timer.round || (i === timer.round && !focus) ? 'done' : undefined} />
                  ))}
                </span>
                <span>{status}</span>
              </div>
            </section>
          </>
        )}
      </div>

      {sheet === 'settings' && (
        <StudySettings settings={{ ...settings, ...plan }} set={set} setPlan={changePlan} onClose={() => setSheet(null)} />
      )}
      {sheet === 'together' && (
        <TogetherSheet table={table} onInvite={inviteBuddy} onLeave={leaveTable} onClose={() => setSheet(null)} />
      )}
    </main>
  )
}

function Toggle({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return (
    <button type="button" className="study-chip" aria-pressed={on} onClick={onClick}>
      {label}
    </button>
  )
}

function Stepper({
  label,
  value,
  min,
  max,
  unit,
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  unit: string
  onChange: (v: number) => void
}) {
  return (
    <div className="study-stepper">
      <span>{label}</span>
      <div>
        <button type="button" aria-label={`Less ${label.toLowerCase()}`} disabled={value <= min} onClick={() => onChange(value - 1)}>
          −
        </button>
        <output>
          {value} {unit}
        </output>
        <button type="button" aria-label={`More ${label.toLowerCase()}`} disabled={value >= max} onClick={() => onChange(value + 1)}>
          +
        </button>
      </div>
    </div>
  )
}

function StudySettings({
  settings,
  set,
  setPlan,
  onClose,
}: {
  settings: Settings
  set: (patch: Partial<Settings>) => void
  /** The lengths: shared, when a buddy is at the table. */
  setPlan: (patch: Partial<StudyPlan>) => void
  onClose: () => void
}) {
  return (
    <Sheet title="Settings" onClose={onClose}>
      <h3>Timer</h3>
      <Stepper label="Focus" value={settings.focus} min={1} max={90} unit="min" onChange={(focus) => setPlan({ focus })} />
      <Stepper label="Short break" value={settings.short} min={1} max={30} unit="min" onChange={(short) => setPlan({ short })} />
      <Stepper label="Long break" value={settings.long} min={1} max={60} unit="min" onChange={(long) => setPlan({ long })} />
      <Stepper label="Rounds before a long break" value={settings.rounds} min={2} max={8} unit="" onChange={(rounds) => setPlan({ rounds })} />
      <Check on={settings.autoStart} label="Start the next round by itself" onChange={(autoStart) => setPlan({ autoStart })} />
      <Check on={settings.chime} label="Play a chime when time is up" onChange={(chime) => set({ chime })} />
      <h3>Camera</h3>
      <Check on={settings.tour} label="Switch between the views by itself while the timer runs" onChange={(tour) => set({ tour })} />
      <h3>Sounds</h3>
      <Check on={settings.sound} label="Rain sounds" onChange={(sound) => set({ sound })} />
      <label className="study-range">
        Volume
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={settings.volume}
          onChange={(e) => set({ volume: Number(e.target.value) })}
        />
      </label>
      <button type="button" className="primary" onClick={onClose}>
        Done
      </button>
    </Sheet>
  )
}

function Check({ on, label, onChange }: { on: boolean; label: string; onChange: (on: boolean) => void }) {
  return (
    <label className="study-check">
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  )
}
