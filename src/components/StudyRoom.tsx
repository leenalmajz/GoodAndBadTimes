import { useQuery } from 'convex/react'
import { type CSSProperties, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { api } from '../../convex/_generated/api'
import { chime, setAmbience, setVolume, stopAmbience } from '../lib/ambience'
import { tzOffset } from '../lib/tzOffset'
import { CharacterFigure } from './Characters'
import cafeHtml from './study/cafe.html?raw'
import libraryHtml from './study/library.html?raw'

/*
 * The study room: a pomodoro timer in a 3D reading room or café, with your character at a table.
 * The rooms are plain HTML made of CSS 3D planes (built once, see study/*.html). Everything that
 * changes (light, lamps, rain, fire, where you look) is a CSS variable on the stage, so React never
 * redraws the room itself.
 */

type Room = 'library' | 'cafe'
type Mode = 'focus' | 'short' | 'long'

type Settings = {
  room: Room
  night: boolean
  rain: boolean
  lamps: boolean
  fire: boolean
  sound: boolean
  volume: number
  focus: number
  short: number
  long: number
  rounds: number
  autoStart: boolean
  chime: boolean
}

type Timer = { mode: Mode; round: number; endsAt: number | null; left: number | null }

const DEFAULTS: Settings = {
  room: 'library',
  night: true,
  rain: true,
  lamps: true,
  fire: true,
  sound: false,
  volume: 0.5,
  focus: 25,
  short: 5,
  long: 15,
  rounds: 4,
  autoStart: false,
  chime: true,
}
const SETTINGS_KEY = 'purple-corn-study'
const TIMER_KEY = 'purple-corn-study-timer'

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback
  } catch {
    return fallback
  }
}

/** The two rooms: how the camera looks at each, and how far it may turn. */
const ROOMS: Record<
  Room,
  {
    name: string
    html: string
    perspective: number
    origin: string
    start: { rx: number; ry: number }
    camera: (rx: number, ry: number) => string
    turn: (ry: number) => number
    tilt: (rx: number) => number
    fit: 'contain' | 'cover'
    hint: string
  }
> = {
  library: {
    name: 'The reading room',
    html: libraryHtml,
    perspective: 1300,
    origin: '50% 40%',
    start: { rx: -14, ry: -14 },
    camera: (rx, ry) => `translateY(-95px) translateZ(-950px) rotateX(${rx}deg) rotateY(${ry}deg)`,
    turn: (ry) => Math.max(-22, Math.min(22, ry)),
    tilt: (rx) => Math.max(-24, Math.min(-4, rx)),
    fit: 'contain',
    hint: 'Six desks, one is yours',
  },
  cafe: {
    name: 'The café',
    html: cafeHtml,
    perspective: 500,
    origin: '50% 50%',
    start: { rx: -6, ry: 0 },
    camera: (rx, ry) => `translateZ(500px) rotateX(${rx}deg) rotateY(${ry}deg) translate3d(-120px, -180px, -100px)`,
    turn: (ry) => ry,
    tilt: (rx) => Math.max(-35, Math.min(30, rx)),
    fit: 'cover',
    hint: 'Every table is a work table',
  },
}

const LIGHT = {
  night: {
    sky: 'linear-gradient(#0f1940, #2a2f6b 70%, #4b3f86)',
    stars: 0.9,
    moon: '#fff4c2',
    moonGlow: '#fff4c280',
    clouds: 0,
    sun: 0,
    wall: '#b8aec8',
    wallSide: '#a9a0bd',
    shade: '#2a2150',
    floor: '#120a1e',
    pend: 0.55,
    lamp: 0.7,
    filter: 'brightness(0.78) saturate(1.05)',
  },
  day: {
    sky: 'linear-gradient(#5aaee8, #bfe6ff)',
    stars: 0,
    moon: '#ffe680',
    moonGlow: '#ffe680cc',
    clouds: 0.9,
    sun: 1,
    wall: '#f3ead8',
    wallSide: '#efe5d2',
    shade: '#c9b894',
    floor: '#3a2216',
    pend: 0.12,
    lamp: 0.15,
    filter: 'none',
  },
}

const MODES: { id: Mode; label: string }[] = [
  { id: 'focus', label: 'Focus' },
  { id: 'short', label: 'Short break' },
  { id: 'long', label: 'Long break' },
]

/** Point the camera: the world's transform, and the turn that keeps flat cut-outs facing you. */
function aimAt(
  room: (typeof ROOMS)[Room],
  { rx, ry }: { rx: number; ry: number },
  world: HTMLElement | null,
  stage: HTMLElement | null,
) {
  world?.style.setProperty('transform', room.camera(rx, ry))
  stage?.style.setProperty('--bb', `rotateY(${-ry}deg) rotateX(${-rx}deg)`)
}

const fmt = (sec: number) => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`

export function StudyRoom({ onBack }: { onBack: () => void }) {
  const board = useQuery(api.board.state, { tzOffset: tzOffset() })
  const [settings, setSettings] = useState<Settings>(() => load(SETTINGS_KEY, DEFAULTS))
  const [timer, setTimer] = useState<Timer>(() =>
    load<Timer>(TIMER_KEY, { mode: 'focus', round: 1, endsAt: null, left: null }),
  )
  const [now, setNow] = useState(() => Date.now())
  const [showSettings, setShowSettings] = useState(false)
  const room = ROOMS[settings.room]

  const set = (patch: Partial<Settings>) => setSettings((s) => ({ ...s, ...patch }))
  useEffect(() => localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)), [settings])
  useEffect(() => localStorage.setItem(TIMER_KEY, JSON.stringify(timer)), [timer])

  // ---- the timer: counts down to a moment, so it stays right when the phone sleeps ----
  const lengthOf = (mode: Mode) => (mode === 'focus' ? settings.focus : mode === 'short' ? settings.short : settings.long) * 60
  const left =
    timer.endsAt !== null ? Math.max(0, Math.ceil((timer.endsAt - now) / 1000)) : (timer.left ?? lengthOf(timer.mode))
  const running = timer.endsAt !== null
  const focus = timer.mode === 'focus'

  useEffect(() => {
    if (timer.endsAt === null) return
    const endsAt = timer.endsAt
    const id = window.setInterval(() => {
      const t = Date.now()
      setNow(t)
      if (t < endsAt) return
      // Time's up: a break after focus (a long one after the last round), then the next round.
      if (settings.chime) chime(settings.volume)
      navigator.vibrate?.(200)
      const wasFocus = timer.mode === 'focus'
      const mode: Mode = wasFocus ? (timer.round % settings.rounds === 0 ? 'long' : 'short') : 'focus'
      const round = wasFocus ? timer.round : timer.mode === 'long' ? 1 : timer.round + 1
      const length = (mode === 'focus' ? settings.focus : mode === 'short' ? settings.short : settings.long) * 60
      setTimer({ mode, round, endsAt: settings.autoStart ? t + length * 1000 : null, left: null })
    }, 250)
    return () => clearInterval(id)
  }, [timer, settings])

  const startPause = () => {
    const t = Date.now()
    setNow(t)
    setTimer((x) => (x.endsAt !== null ? { ...x, endsAt: null, left } : { ...x, endsAt: t + left * 1000, left: null }))
  }
  const reset = () => setTimer((x) => ({ ...x, endsAt: null, left: null }))
  const pickMode = (mode: Mode) => setTimer((x) => ({ ...x, mode, endsAt: null, left: null }))

  useEffect(() => {
    const before = document.title
    document.title = running ? `${fmt(left)} · ${focus ? 'Focus' : 'Break'}` : before
    return () => {
      document.title = before
    }
  }, [running, left, focus])

  // ---- sounds ----
  useEffect(() => {
    setAmbience({
      rain: settings.sound && settings.rain,
      fire: settings.sound && settings.fire && settings.room === 'cafe',
    })
  }, [settings.sound, settings.rain, settings.fire, settings.room])
  useEffect(() => setVolume(settings.volume), [settings.volume])
  useEffect(() => stopAmbience, [])

  // ---- the stage: size, camera and dragging to look around ----
  const frameRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const worldRef = useRef<HTMLDivElement>(null)
  const look = useRef({ ...room.start })
  const drag = useRef<{ x: number; y: number; rx: number; ry: number } | null>(null)
  const [scale, setScale] = useState(1)
  const [me, setMe] = useState<HTMLElement | null>(null)
  const worldHtml = useMemo(() => ({ __html: room.html }), [room.html])

  const aim = () => aimAt(room, look.current, worldRef.current, stageRef.current)

  // A new room: look from its starting place, and find the seat to draw your character in.
  useLayoutEffect(() => {
    look.current = { ...room.start }
    aimAt(room, look.current, worldRef.current, stageRef.current)
    setMe(worldRef.current?.querySelector<HTMLElement>('.sr-me') ?? null)
  }, [room])

  useLayoutEffect(() => {
    const frame = frameRef.current
    if (!frame) return
    const fit = () => {
      const w = frame.clientWidth / 1200
      const h = frame.clientHeight / 800
      setScale(room.fit === 'cover' ? Math.max(w, h) : Math.min(w * 1.25, h))
    }
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(frame)
    return () => observer.disconnect()
  }, [room.fit])

  const turnBy = (deg: number) => {
    look.current.ry = room.turn(look.current.ry + deg)
    aim()
  }

  // The wall clock in the reading room shows the timer.
  useEffect(() => {
    const world = worldRef.current
    if (!world) return
    const clock = world.querySelector('[data-hole="clock"]')
    const mode = world.querySelector('[data-hole="mode"]')
    if (clock) clock.textContent = fmt(left)
    if (mode) mode.textContent = focus ? 'FOCUS' : 'BREAK'
  })

  const light = settings.night ? LIGHT.night : LIGHT.day
  const frac = left / lengthOf(timer.mode)
  const vars = {
    '--sky': light.sky,
    '--starOpacity': light.stars,
    '--moon': light.moon,
    '--moonGlow': light.moonGlow,
    '--cloudOpacity': light.clouds,
    '--sunOpacity': light.sun,
    '--wallBg': light.wall,
    '--wallSideBg': light.wallSide,
    '--wallShade': light.shade,
    '--floorShade': light.floor,
    '--pendGlow': settings.lamps ? light.pend : 0,
    '--bulbOn': settings.lamps ? (focus ? 0.95 : 0.5) : 0,
    '--glowSoft': settings.lamps ? light.lamp * (focus ? 1 : 0.5) : 0,
    '--fireOn': settings.fire ? 1 : 0,
    '--ringColor': focus ? '#8b5cf6' : '#26b5a0',
    '--ringDash': `${(frac * 452.4).toFixed(1)} 460`,
  } as CSSProperties

  const status = focus
    ? `Round ${timer.round} of ${settings.rounds} · ${running ? 'studying quietly' : 'ready when you are'}`
    : timer.mode === 'long'
      ? 'Long break · well done, rest a while'
      : 'Short break · stretch and sip some water'

  return (
    <main className="study">
      <div
        ref={frameRef}
        className="study-frame"
        onPointerDown={(e) => {
          drag.current = { x: e.clientX, y: e.clientY, ...look.current }
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => {
          const d = drag.current
          if (!d) return
          const cafe = settings.room === 'cafe'
          look.current = {
            ry: room.turn(d.ry + ((e.clientX - d.x) * (cafe ? 0.25 : 0.12)) / scale),
            rx: room.tilt(d.rx - ((e.clientY - d.y) * (cafe ? 0.15 : 0.08)) / scale),
          }
          aim()
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
      >
        <div
          ref={stageRef}
          className="study-stage"
          data-rain={settings.rain}
          data-mode={focus ? 'focus' : 'break'}
          style={{
            ...vars,
            transform: `translate(-50%, -50%) scale(${scale})`,
          }}
        >
          <div className="study-perspective" style={{ perspective: room.perspective, perspectiveOrigin: room.origin, filter: light.filter }}>
            <div ref={worldRef} className="study-world" dangerouslySetInnerHTML={worldHtml} />
          </div>
        </div>
      </div>
      {me &&
        board &&
        createPortal(
          <svg width={me.dataset.w} height={me.dataset.h} viewBox={me.dataset.vb} aria-hidden="true">
            <CharacterFigure character={board.character} accessory={board.accessory} />
          </svg>,
          me,
        )}

      <header className="study-top">
        <button type="button" className="study-chip" onClick={onBack}>
          ← Corn Path
        </button>
        <div className="study-title">
          <h1>{room.name}</h1>
          <p>{room.hint} · drag to look around</p>
        </div>
        <button type="button" className="study-chip round" aria-label="Settings" onClick={() => setShowSettings(true)}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <circle cx="12" cy="12" r="3.2" />
            <path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7" strokeLinecap="round" />
          </svg>
        </button>
      </header>

      <div className="study-controls">
        <div className="study-segment" role="group" aria-label="Room">
          {(['library', 'cafe'] as const).map((r) => (
            <button key={r} type="button" aria-pressed={settings.room === r} onClick={() => set({ room: r })}>
              {r === 'library' ? 'Library' : 'Café'}
            </button>
          ))}
        </div>
        <div className="study-segment" role="group" aria-label="Light">
          <button type="button" aria-pressed={settings.night} onClick={() => set({ night: true })}>
            Night
          </button>
          <button type="button" aria-pressed={!settings.night} onClick={() => set({ night: false })}>
            Day
          </button>
        </div>
        <Toggle on={settings.rain} label="Rain" onClick={() => set({ rain: !settings.rain })} />
        <Toggle on={settings.lamps} label="Lamps" onClick={() => set({ lamps: !settings.lamps })} />
        {settings.room === 'cafe' && <Toggle on={settings.fire} label="Fire" onClick={() => set({ fire: !settings.fire })} />}
        <Toggle on={settings.sound} label={settings.sound ? 'Sound on' : 'Sound off'} onClick={() => set({ sound: !settings.sound })} />
        <button type="button" className="study-chip round" aria-label="Turn left" onClick={() => turnBy(settings.room === 'cafe' ? -30 : -8)}>
          ‹
        </button>
        <button type="button" className="study-chip round" aria-label="Turn right" onClick={() => turnBy(settings.room === 'cafe' ? 30 : 8)}>
          ›
        </button>
      </div>

      <section className="study-timer" aria-label="Pomodoro timer">
        <div className="study-segment" role="group" aria-label="Timer">
          {MODES.map((m) => (
            <button key={m.id} type="button" aria-pressed={timer.mode === m.id} onClick={() => pickMode(m.id)}>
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
              {running ? 'Pause' : left < lengthOf(timer.mode) ? 'Resume' : 'Start'}
            </button>
            <button type="button" className="study-reset" onClick={reset}>
              Reset
            </button>
          </div>
        </div>
        <div className="study-status">
          <span className="study-dots" aria-hidden="true">
            {Array.from({ length: settings.rounds }, (_, i) => i + 1).map((i) => (
              <i key={i} className={i < timer.round || (i === timer.round && !focus) ? 'done' : undefined} />
            ))}
          </span>
          <span>{status}</span>
        </div>
      </section>

      {showSettings && <StudySettings settings={settings} set={set} onClose={() => setShowSettings(false)} />}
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
  onClose,
}: {
  settings: Settings
  set: (patch: Partial<Settings>) => void
  onClose: () => void
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="study-sheet-backdrop" onClick={onClose}>
      <div className="study-sheet" role="dialog" aria-modal="true" aria-labelledby="study-settings-title" onClick={(e) => e.stopPropagation()}>
        <h2 id="study-settings-title">Settings</h2>
        <h3>Timer</h3>
        <Stepper label="Focus" value={settings.focus} min={1} max={90} unit="min" onChange={(focus) => set({ focus })} />
        <Stepper label="Short break" value={settings.short} min={1} max={30} unit="min" onChange={(short) => set({ short })} />
        <Stepper label="Long break" value={settings.long} min={1} max={60} unit="min" onChange={(long) => set({ long })} />
        <Stepper label="Rounds before a long break" value={settings.rounds} min={2} max={8} unit="" onChange={(rounds) => set({ rounds })} />
        <label className="study-check">
          <input type="checkbox" checked={settings.autoStart} onChange={(e) => set({ autoStart: e.target.checked })} />
          Start the next round by itself
        </label>
        <label className="study-check">
          <input type="checkbox" checked={settings.chime} onChange={(e) => set({ chime: e.target.checked })} />
          Play a chime when time is up
        </label>
        <h3>Sounds</h3>
        <label className="study-check">
          <input type="checkbox" checked={settings.sound} onChange={(e) => set({ sound: e.target.checked })} />
          Rain and fire sounds
        </label>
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
      </div>
    </div>
  )
}
