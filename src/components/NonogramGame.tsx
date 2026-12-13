import { useEffect, useRef, useState } from 'react'
import { isSolved, lineDone, nextNonogram, pictureKey, type Cell, type Nonogram, type NonoSize } from '../lib/nonogram'

/** 0 empty, 1 filled, 2 marked with an X (a note that it's empty). */
type Mark = 0 | 1 | 2
type Saved = { puzzle: Nonogram; grid: Mark[]; hints: number }

const KEY = 'pc-nonogram'
const SOLVED_KEY = 'pc-nonogram-solved'
const SIZES: { size: NonoSize; name: string; sub: string }[] = [
  { size: 5, name: 'Small · 5×5', sub: 'A quick little picture' },
  { size: 10, name: 'Medium · 10×10', sub: 'Settle in for a few minutes' },
  { size: 15, name: 'Big · 15×15', sub: 'A long, absorbing one' },
]

const toCells = (grid: Mark[]) => grid.map((m) => (m === 1 ? 1 : 0)) as Cell[]

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

export function NonogramGame({ onBack }: { onBack: () => void }) {
  const [game, setGame] = useState<Saved | null>(() => read<Saved | null>(KEY, null))
  const [choosing, setChoosing] = useState(() => read<Saved | null>(KEY, null) === null)
  const [mode, setMode] = useState<1 | 2>(1)
  const [history, setHistory] = useState<Mark[][]>([])
  const [flash, setFlash] = useState<number | null>(null)
  const paint = useRef<{ value: Mark; from: Mark } | null>(null)
  const lastCell = useRef<number | null>(null)
  const gridRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (game) localStorage.setItem(KEY, JSON.stringify(game))
  }, [game])

  // Celebrate once, and remember solved pictures so they aren't repeated.
  const solvedNow = game !== null && isSolved(game.puzzle, toCells(game.grid))
  useEffect(() => {
    if (!solvedNow || !game) return
    paint.current = null
    navigator.vibrate?.([30, 60, 30])
    if (game.puzzle.name) {
      const solved = read<string[]>(SOLVED_KEY, [])
      localStorage.setItem(SOLVED_KEY, JSON.stringify([...new Set([...solved, pictureKey(game.puzzle)])]))
    }
  }, [solvedNow]) // eslint-disable-line react-hooks/exhaustive-deps

  const start = (size: NonoSize) => {
    const solved = read<string[]>(SOLVED_KEY, [])
    const puzzle = nextNonogram(size, solved)
    setGame({ puzzle, grid: Array(size * size).fill(0), hints: 0 })
    setHistory([])
    setMode(1)
    setChoosing(false)
  }

  if (choosing || !game) {
    return (
      <main className="screen checkin">
        <button type="button" className="link-button back" onClick={game ? () => setChoosing(false) : onBack}>
          ← Back
        </button>
        <section>
          <h1>Nonogram</h1>
          <p className="muted">
            The numbers tell you how many squares in a row to colour. <strong>3 1</strong> means three together, a gap, then one.
            Colour them all in to reveal a picture.
          </p>
        </section>
        <div className="pattern-list">
          {SIZES.map((s) => (
            <button key={s.size} type="button" className="pattern-option" onClick={() => start(s.size)}>
              <strong>{s.name}</strong>
              <span className="pattern-when">{s.sub}</span>
            </button>
          ))}
        </div>
      </main>
    )
  }

  const { puzzle, grid } = game
  const n = puzzle.size
  const filled = toCells(grid)
  const won = isSolved(puzzle, filled)

  const setCell = (i: number) => {
    const p = paint.current
    if (!p || lastCell.current === i) return
    lastCell.current = i
    // Read the latest grid: a fast drag paints several squares before React re-renders.
    setGame((g) => {
      if (!g || g.grid[i] !== p.from || g.grid[i] === p.value) return g
      const next = [...g.grid]
      next[i] = p.value
      return { ...g, grid: next }
    })
    navigator.vibrate?.(6)
  }

  const cellAt = (x: number, y: number) => {
    const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-i]')
    return el && gridRef.current?.contains(el) ? Number(el.dataset.i) : null
  }

  const onDown = (e: React.PointerEvent) => {
    if (won) return
    const i = cellAt(e.clientX, e.clientY)
    if (i === null) return
    e.currentTarget.setPointerCapture(e.pointerId)
    // Dragging repeats whatever the first square did: fill, mark, or clear.
    const from = grid[i]
    paint.current = { from, value: from === mode ? 0 : mode }
    lastCell.current = null
    setHistory((h) => [...h.slice(-99), grid])
    setCell(i)
  }

  const onMove = (e: React.PointerEvent) => {
    if (!paint.current) return
    const i = cellAt(e.clientX, e.clientY)
    if (i !== null) setCell(i)
  }

  const onUp = () => {
    paint.current = null
  }

  const undo = () => {
    const prev = history.at(-1)
    if (!prev) return
    setHistory((h) => h.slice(0, -1))
    setGame({ ...game, grid: prev })
  }

  const hint = () => {
    // Correct one square: a wrong fill first, then a missing one.
    const wrong = grid.findIndex((m, i) => m === 1 && !puzzle.solution[i])
    const missing = grid.findIndex((m, i) => m !== 1 && puzzle.solution[i])
    const i = wrong !== -1 ? wrong : missing
    if (i === -1) return
    setHistory((h) => [...h.slice(-99), grid])
    const next = [...grid]
    next[i] = puzzle.solution[i] ? 1 : 2
    setGame({ ...game, grid: next, hints: game.hints + 1 })
    setFlash(i)
    window.setTimeout(() => setFlash(null), 900)
  }

  const clueSize = n === 15 ? 'small' : n === 10 ? 'medium' : 'large'

  return (
    <main className="screen checkin game-screen">
      <div className="game-top">
        <button type="button" className="link-button" onClick={onBack}>
          ← Back
        </button>
        <span className="muted">
          {n}×{n} nonogram
        </span>
        <button type="button" className="link-button" onClick={() => setChoosing(true)}>
          New
        </button>
      </div>

      <div className={`nono nono-${clueSize}${won ? ' won' : ''}`} style={{ '--n': n } as React.CSSProperties}>
        <div className="nono-corner" />
        <div className="nono-cols">
          {puzzle.cols.map((clue, c) => (
            <div key={c} className={`nono-clue col${lineDone(filled, n, 'col', c, clue) ? ' done' : ''}`}>
              {clue.map((v, k) => (
                <span key={k}>{v}</span>
              ))}
            </div>
          ))}
        </div>
        <div className="nono-rows">
          {puzzle.rows.map((clue, r) => (
            <div key={r} className={`nono-clue row${lineDone(filled, n, 'row', r, clue) ? ' done' : ''}`}>
              {clue.map((v, k) => (
                <span key={k}>{v}</span>
              ))}
            </div>
          ))}
        </div>
        <div
          ref={gridRef}
          className="nono-grid"
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          role="grid"
          aria-label="Nonogram grid"
        >
          {grid.map((m, i) => {
            const r = Math.floor(i / n)
            const c = i % n
            const cls = [
              'nono-cell',
              m === 1 ? 'on' : m === 2 ? 'x' : '',
              c % 5 === 4 && c !== n - 1 ? 'edge-r' : '',
              r % 5 === 4 && r !== n - 1 ? 'edge-b' : '',
              flash === i ? 'flash' : '',
            ]
              .filter(Boolean)
              .join(' ')
            return (
              <span
                key={i}
                data-i={i}
                className={cls}
                style={won ? { animationDelay: `${(r + c) * 30}ms` } : undefined}
                aria-label={`Row ${r + 1}, column ${c + 1}${m === 1 ? ', filled' : m === 2 ? ', crossed' : ''}`}
              />
            )
          })}
        </div>
      </div>

      {won ? (
        <section className="card center-text game-won">
          <p className="game-won-emoji" aria-hidden="true">
            {puzzle.emoji ?? '💜'}
          </p>
          <h2>{puzzle.name ? `You revealed ${puzzle.name}!` : 'You solved it'}</h2>
          <p className="muted">
            {game.hints === 0 ? 'Every square, all on your own.' : 'Finished. A little help is still finishing.'}
          </p>
          <button type="button" className="primary" onClick={() => setChoosing(true)}>
            Another one
          </button>
        </section>
      ) : (
        <div className="game-tools">
          <div className="nono-mode" role="radiogroup" aria-label="What tapping does">
            <button type="button" role="radio" aria-checked={mode === 1} onClick={() => setMode(1)}>
              <span className="mode-fill" aria-hidden="true" />
              Colour
            </button>
            <button type="button" role="radio" aria-checked={mode === 2} onClick={() => setMode(2)}>
              <span className="mode-x" aria-hidden="true">
                ✕
              </span>
              Cross out
            </button>
          </div>
          <button type="button" onClick={undo} disabled={!history.length}>
            <span aria-hidden="true">↶</span>Undo
          </button>
          <button type="button" onClick={hint}>
            <span aria-hidden="true">💡</span>Hint
          </button>
        </div>
      )}
    </main>
  )
}
