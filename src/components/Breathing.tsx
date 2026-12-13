import { useEffect, useRef, useState } from 'react'
import { CornIcon } from './CornIcon'

type Kind = 'in' | 'hold' | 'out'
type Phase = { kind: Kind; label: string; secs: number }
type Pattern = { id: string; name: string; when: string; phases: Phase[] }

const PATTERNS: Pattern[] = [
  {
    id: 'box',
    name: 'Box breathing',
    when: 'Steadies you when everything feels too much',
    phases: [
      { kind: 'in', label: 'Breathe in', secs: 4 },
      { kind: 'hold', label: 'Hold', secs: 4 },
      { kind: 'out', label: 'Breathe out', secs: 4 },
      { kind: 'hold', label: 'Hold', secs: 4 },
    ],
  },
  {
    id: '478',
    name: '4 · 7 · 8',
    when: 'For panic, or when you can’t fall asleep',
    phases: [
      { kind: 'in', label: 'Breathe in', secs: 4 },
      { kind: 'hold', label: 'Hold', secs: 7 },
      { kind: 'out', label: 'Breathe out slowly', secs: 8 },
    ],
  },
  {
    id: 'calm',
    name: 'Calm',
    when: 'A longer breath out tells your body it’s safe',
    phases: [
      { kind: 'in', label: 'Breathe in', secs: 4 },
      { kind: 'out', label: 'Breathe out', secs: 6 },
    ],
  },
  {
    id: 'sigh',
    name: 'Quick reset',
    when: 'Two breaths in, one long sigh out. Fast relief',
    phases: [
      { kind: 'in', label: 'Breathe in', secs: 2 },
      { kind: 'in', label: 'A little more', secs: 1 },
      { kind: 'out', label: 'Long sigh out', secs: 6 },
    ],
  },
]
const MINUTES = [1, 3, 5]
const SMALL = 0.55

type Run = { phase: number; phaseStart: number; startedAt: number; cycles: number }

/** A soft chime for phase changes (Web Audio, no files). */
function chime(ctx: AudioContext, kind: Kind) {
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = 'sine'
  osc.frequency.value = kind === 'in' ? 528 : kind === 'out' ? 396 : 440
  gain.gain.setValueAtTime(0.0001, ctx.currentTime)
  gain.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + 0.05)
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.9)
  osc.connect(gain).connect(ctx.destination)
  osc.start()
  osc.stop(ctx.currentTime + 1)
}

export function Breathing({ onBack }: { onBack: () => void }) {
  const [patternId, setPatternId] = useState(PATTERNS[0].id)
  const [minutes, setMinutes] = useState(3)
  const [sound, setSound] = useState(false)
  const [run, setRun] = useState<Run | null>(null)
  const [done, setDone] = useState<{ seconds: number } | null>(null)
  const [now, setNow] = useState(0)
  const audio = useRef<AudioContext | null>(null)
  const pattern = PATTERNS.find((p) => p.id === patternId) ?? PATTERNS[0]

  // Advance to the next phase when the current one ends; stop after a full cycle past the time limit.
  useEffect(() => {
    if (!run) return
    const phase = pattern.phases[run.phase]
    const id = window.setTimeout(() => {
      const next = (run.phase + 1) % pattern.phases.length
      const endOfCycle = next === 0
      const t = Date.now()
      if (endOfCycle && t - run.startedAt >= minutes * 60_000) {
        setRun(null)
        setDone({ seconds: Math.round((t - run.startedAt) / 1000) })
        return
      }
      const nextPhase = pattern.phases[next]
      navigator.vibrate?.(nextPhase.kind === 'hold' ? 15 : 40)
      if (sound && audio.current) chime(audio.current, nextPhase.kind)
      setRun({ ...run, phase: next, phaseStart: t, cycles: run.cycles + (endOfCycle ? 1 : 0) })
    }, phase.secs * 1000)
    return () => window.clearTimeout(id)
  }, [run, pattern, minutes, sound])

  // Countdown display.
  useEffect(() => {
    if (!run) return
    const id = window.setInterval(() => setNow(Date.now()), 200)
    return () => window.clearInterval(id)
  }, [run])

  // Keep the screen on while breathing.
  useEffect(() => {
    if (!run) return
    let lock: WakeLockSentinel | null = null
    navigator.wakeLock
      ?.request('screen')
      .then((l) => (lock = l))
      .catch(() => {})
    return () => void lock?.release()
  }, [run !== null]) // eslint-disable-line react-hooks/exhaustive-deps

  const start = () => {
    if (sound) {
      audio.current ??= new AudioContext()
      void audio.current.resume()
      chime(audio.current, 'in')
    }
    navigator.vibrate?.(40)
    const t = Date.now()
    setDone(null)
    setNow(t)
    setRun({ phase: 0, phaseStart: t, startedAt: t, cycles: 0 })
  }

  if (run) {
    const phase = pattern.phases[run.phase]
    // Size at the start of this phase: after an "in" it's big, after an "out" small.
    const prev = pattern.phases[(run.phase - 1 + pattern.phases.length) % pattern.phases.length]
    const target = phase.kind === 'in' ? 1 : phase.kind === 'out' ? SMALL : prev.kind === 'in' || (prev.kind === 'hold' && run.phase === 0) ? 1 : SMALL
    const left = Math.max(1, Math.ceil(phase.secs - (now - run.phaseStart) / 1000))
    const elapsed = Math.floor((now - run.startedAt) / 1000)
    return (
      <div className={`breath-screen kind-${phase.kind}`}>
        <div className="breath-stage">
          <div
            className="breath-circle"
            style={{
              transform: `scale(${target})`,
              transitionDuration: phase.kind === 'hold' ? '0.3s' : `${phase.secs}s`,
            }}
          />
          <div className="breath-center">
            <CornIcon size={56} />
          </div>
        </div>
        <p className="breath-label" aria-live="polite">
          {phase.label}
        </p>
        <p className="breath-count">{left}</p>
        <p className="breath-meta">
          {pattern.name} · {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, '0')} / {minutes}:00
        </p>
        <button
          type="button"
          className="breath-stop"
          onClick={() => {
            setRun(null)
            setDone({ seconds: elapsed })
          }}
        >
          I'm done
        </button>
      </div>
    )
  }

  if (done) {
    return (
      <main className="screen checkin">
        <section className="card center-text">
          <p className="feed-emoji">🌬️</p>
          <h1>Well done 💜</h1>
          <p className="muted">
            You breathed for{' '}
            {done.seconds >= 60
              ? `${Math.floor(done.seconds / 60)} min${done.seconds % 60 >= 30 ? ' and a half' : ''}`
              : `${done.seconds} seconds`}
            . Notice your shoulders, your jaw, your hands. Let them soften.
          </p>
        </section>
        <button type="button" className="primary" onClick={start}>
          Breathe again
        </button>
        <button type="button" className="secondary" onClick={onBack}>
          Done
        </button>
      </main>
    )
  }

  return (
    <main className="screen checkin">
      <button type="button" className="link-button back" onClick={onBack}>
        ← Back
      </button>
      <section>
        <h1>Breathing</h1>
        <p className="muted">Follow the circle. In as it grows, out as it shrinks.</p>
      </section>

      <div className="pattern-list" role="radiogroup" aria-label="Breathing rhythm">
        {PATTERNS.map((p) => (
          <button
            key={p.id}
            type="button"
            role="radio"
            aria-checked={p.id === patternId}
            className="pattern-option"
            onClick={() => setPatternId(p.id)}
          >
            <strong>{p.name}</strong>
            <span className="pattern-when">{p.when}</span>
            <span className="pattern-steps">{p.phases.map((ph) => `${ph.label} ${ph.secs}s`).join(' · ')}</span>
          </button>
        ))}
      </div>

      <section className="card">
        <h2>How long?</h2>
        <div className="chips">
          {MINUTES.map((m) => (
            <button key={m} type="button" className="chip" aria-pressed={m === minutes} onClick={() => setMinutes(m)}>
              {m} min
            </button>
          ))}
        </div>
        <label className="toggle-row">
          <input type="checkbox" checked={sound} onChange={(e) => setSound(e.target.checked)} />
          <span>Soft sound at each change</span>
        </label>
      </section>

      <button type="button" className="primary" onClick={start}>
        Start
      </button>
    </main>
  )
}
