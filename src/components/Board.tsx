import { useMutation, useQuery } from 'convex/react'
import { api } from '../../convex/_generated/api'
import { GIFTS, giftAt } from '../../convex/boardSquares'
import { CharacterFigure } from './Characters'
import { tzOffset } from '../lib/tzOffset'
import { TodayGoals } from './TodayGoals'
import { WakeUpCard } from './WakeUpCard'

const DAY_MS = 24 * 60 * 60 * 1000
const STEP_Y = 56
const WIDTH = 300
/** How many squares the board shows: two behind you, the rest ahead. */
const SHOWN = 7

/** A square's spot: the path climbs upward and winds left and right. `top` is the highest square shown. */
function spot(s: number, top: number) {
  return { x: WIDTH / 2 + 95 * Math.sin(s * 0.9), y: (top - s) * STEP_Y + 72 }
}

/** The stretch of path around the character, drawn bottom to top. */
export function PathView({
  square,
  character,
  accessory,
  resting,
}: {
  square: number
  character: number
  accessory: string | null
  resting: boolean
}) {
  const low = Math.max(0, square - 2)
  const top = low + SHOWN - 1
  const height = (top - low) * STEP_Y + 110

  let road = ''
  for (let s = low - 0.5; s <= top + 0.5; s += 0.1) {
    const p = spot(s, top)
    road += `${road ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)} `
  }

  const squares = []
  for (let s = low; s <= top; s++) squares.push(s)
  const me = spot(square, top)

  return (
    <svg
      className="board-path"
      viewBox={`0 0 ${WIDTH} ${height}`}
      role="img"
      aria-label={`Your character is on square ${square}${resting ? ', resting' : ''}`}
    >
      <path className="board-road-edge" d={road} />
      <path className="board-road" d={road} />
      {squares.map((s) => {
        const p = spot(s, top)
        const gift = giftAt(s)
        const passed = s <= square
        const kind = s === 0 ? 'start' : gift ? (passed ? 'gift open' : 'gift') : passed ? 'passed' : 'ahead'
        return (
          <g key={s} className={`board-square ${kind}`} transform={`translate(${p.x} ${p.y})`}>
            <circle r="21" />
            <text className={gift ? 'board-emoji' : 'board-number'} dy="0.35em">
              {s === 0 ? 'Start' : gift ? (passed ? gift.emoji : '🎁') : s}
            </text>
          </g>
        )
      })}
      <g className="board-me" transform={`translate(${me.x} ${me.y - 46}) scale(0.45)`}>
        <CharacterFigure character={character} accessory={accessory} />
      </g>
      {resting && (
        <text className="board-zzz" x={me.x + 24} y={me.y - 66}>
          💤
        </text>
      )}
    </svg>
  )
}

/** Weekday letter for a local day number. */
function weekday(day: number) {
  return new Date(day * DAY_MS).toLocaleDateString(undefined, { weekday: 'narrow', timeZone: 'UTC' })
}

/** The Corn Path: your character on the board, the last two weeks, today's goals, wake-up time and accessories. */
export function Board({ onBack }: { onBack: () => void }) {
  const state = useQuery(api.board.state, { tzOffset: tzOffset() })
  const wear = useMutation(api.board.wear)

  return (
    <main className="screen checkin">
      <button type="button" className="link-button back" onClick={onBack}>
        ← Back
      </button>
      <section>
        <h1>The Corn Path</h1>
        <p className="muted">
          Do what you set out to do today and your character moves one square. On a hard day, one thing is enough.
        </p>
      </section>

      {state === undefined || state === null ? (
        <p className="muted">Loading…</p>
      ) : (
        <>
          <section className="card board-card">
            <PathView
              square={state.square}
              character={state.character}
              accessory={state.accessory}
              resting={!state.steppedToday}
            />
            <ol className="day-row" aria-label="The last two weeks">
              {state.recentDays.map((d) => (
                <li key={d.day} className={d.today && !d.stepped ? 'waiting' : undefined}>
                  <span aria-hidden="true">{d.stepped ? '🌽' : d.today ? '' : '💤'}</span>
                  <span className="day-letter">{weekday(d.day)}</span>
                  <span className="day-sun" aria-hidden="true">
                    {d.wokeOnTime ? '☀️' : ''}
                  </span>
                  <span className="sr-only">
                    {d.stepped ? 'moved forward' : d.today ? 'today' : 'rested'}
                    {d.wokeOnTime ? ', woke up on time' : ''}
                  </span>
                </li>
              ))}
            </ol>
          </section>

          <TodayGoals />

          <WakeUpCard />

          <section className="card">
            <h2>Accessories</h2>
            <p className="muted small">Every 5th square has one. Tap to wear it, tap again to take it off.</p>
            <div className="accessory-grid">
              {GIFTS.map((g) => {
                const unlocked = g.square <= state.square
                const wearing = state.accessory === g.id
                return (
                  <button
                    key={g.id}
                    type="button"
                    className="accessory-tile"
                    aria-pressed={wearing}
                    disabled={!unlocked}
                    onClick={() => void wear({ accessory: wearing ? null : g.id }).catch(() => {})}
                  >
                    <span className="accessory-emoji" aria-hidden="true">
                      {unlocked ? g.emoji : '🎁'}
                    </span>
                    <span>{unlocked ? g.name : `Square ${g.square}`}</span>
                  </button>
                )
              })}
            </div>
          </section>
        </>
      )}
    </main>
  )
}
