import { useEffect, useState } from 'react'
import { hint as nextPlacement, teachHint } from 'sudoku-core'
import { conflicts, LEVELS, makeSudoku, PEERS, type Difficulty, type Grid } from '../lib/sudoku'

type Saved = {
  difficulty: Difficulty
  puzzle: Grid
  solution: Grid
  values: Grid
  notes: number[][] // pencil marks per cell
  hints: number
}

/** What the hint card shows: squares that don't fit yet, or the next logical step explained. */
type Tip =
  | { kind: 'wrong'; cells: number[] }
  | {
      kind: 'teach'
      label: string
      explanation: string
      focus: number | null
      region: number[]
      related: number[]
      place: { index: number; value: number } | null
    }

const KEY = 'pc-sudoku'

function load(): Saved | null {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as Saved) : null
  } catch {
    return null
  }
}

export function SudokuGame({ onBack }: { onBack: () => void }) {
  const [game, setGame] = useState<Saved | null>(load)
  const [choosing, setChoosing] = useState(() => load() === null)
  const [selected, setSelected] = useState<number | null>(null)
  const [noteMode, setNoteMode] = useState(false)
  const [history, setHistory] = useState<Pick<Saved, 'values' | 'notes'>[]>([])
  const [making, setMaking] = useState<Difficulty | null>(null)
  const [failed, setFailed] = useState(false)
  const [tip, setTip] = useState<Tip | null>(null)

  useEffect(() => {
    if (game) localStorage.setItem(KEY, JSON.stringify(game))
  }, [game])

  const start = (difficulty: Difficulty) => {
    setMaking(difficulty)
    setFailed(false)
    makeSudoku(difficulty)
      .then(({ puzzle, solution }) => {
        setGame({ difficulty, puzzle, solution, values: [...puzzle], notes: Array.from({ length: 81 }, () => []), hints: 0 })
        setHistory([])
        setSelected(null)
        setNoteMode(false)
        setTip(null)
        setChoosing(false)
      })
      .catch(() => setFailed(true))
      .finally(() => setMaking(null))
  }

  if (choosing || !game) {
    return (
      <main className="screen checkin">
        <button type="button" className="link-button back" onClick={game ? () => setChoosing(false) : onBack}>
          ← Back
        </button>
        <section>
          <h1>Sudoku</h1>
          <p className="muted">
            Pick how much of a puzzle you want. Levels go by the kind of thinking a puzzle needs, not just how many numbers are
            missing. You can stop any time, it’ll be here when you come back.
          </p>
        </section>
        <div className="sd-levels">
          {LEVELS.map((l, k) => (
            <button
              key={l.id}
              type="button"
              className="pattern-option"
              onClick={() => start(l.id)}
              disabled={making !== null}
              aria-busy={making === l.id}
            >
              <span className="sd-level-name">
                <strong>{l.name}</strong>
                <span className="sd-level-dots" aria-label={`Level ${k + 1} of 10`}>
                  {LEVELS.map((_, d) => (
                    <i key={d} className={d <= k ? 'on' : ''} />
                  ))}
                </span>
              </span>
              <span className="pattern-when">{making === l.id ? 'Making your puzzle…' : l.sub}</span>
            </button>
          ))}
        </div>
        {failed && <p className="error">Couldn’t make a puzzle. Please try again.</p>}
      </main>
    )
  }

  const { values, puzzle, notes } = game
  const bad = conflicts(values)
  const won = values.every((v, i) => v === game.solution[i])
  const selValue = selected !== null ? values[selected] : 0
  const counts = Array.from({ length: 10 }, (_, n) => values.filter((v) => v === n).length)

  const update = (next: Pick<Saved, 'values' | 'notes'>, extra?: Partial<Saved>) => {
    setHistory((h) => [...h.slice(-99), { values, notes }])
    setGame({ ...game, ...next, ...extra })
    setTip(null)
  }

  const placeValue = (i: number, n: number, extra?: Partial<Saved>) => {
    const nextValues = [...values]
    nextValues[i] = n
    // Placing a number clears that pencil mark from its row, column and box.
    const nextNotes = notes.map((cell, k) => (k === i ? [] : PEERS[i].includes(k) ? cell.filter((x) => x !== n) : cell))
    update({ values: nextValues, notes: nextNotes }, extra)
  }

  const press = (n: number) => {
    if (selected === null || puzzle[selected] || won) return
    if (noteMode) {
      if (values[selected]) return
      const cell = notes[selected]
      const nextNotes = [...notes]
      nextNotes[selected] = cell.includes(n) ? cell.filter((x) => x !== n) : [...cell, n].sort()
      update({ values, notes: nextNotes })
      return
    }
    if (values[selected] === n) {
      const nextValues = [...values]
      nextValues[selected] = 0
      update({ values: nextValues, notes })
    } else placeValue(selected, n)
    navigator.vibrate?.(8)
  }

  const erase = () => {
    if (selected === null || puzzle[selected]) return
    const nextValues = [...values]
    nextValues[selected] = 0
    const nextNotes = [...notes]
    nextNotes[selected] = []
    update({ values: nextValues, notes: nextNotes })
  }

  const hint = () => {
    if (tip) return setTip(null)
    // Squares that don't match the answer come first: logic hints only make sense on a correct board.
    const wrong = values.flatMap((v, i) => (v && v !== game.solution[i] ? [i] : []))
    if (wrong.length) return setTip({ kind: 'wrong', cells: wrong })
    const board = values.map((v) => v || null)
    const t = teachHint(board)
    // The next placement by logic, so "Fill it in" always teaches a real step.
    const placed = nextPlacement(board)
      .steps?.flatMap((s) => s.updates)
      .find((u) => u.filledValue)
    const place =
      t?.type === 'value' && t.focusCell !== null && t.digit
        ? { index: t.focusCell, value: t.digit }
        : placed?.filledValue
          ? { index: placed.index, value: placed.filledValue }
          : null
    setTip({
      kind: 'teach',
      label: t?.label ?? 'One square to fill',
      explanation: t?.explanation ?? 'Here’s a square you can be sure of.',
      focus: t?.focusCell ?? place?.index ?? null,
      region: t?.regionCells ?? [],
      related: [...(t?.relatedCells ?? []), ...(t?.digitCells ?? [])],
      place,
    })
    setGame({ ...game, hints: game.hints + 1 })
  }

  const fillHint = () => {
    if (tip?.kind !== 'teach' || !tip.place) return
    const { index, value } = tip.place
    placeValue(index, value)
    setSelected(index)
  }

  const clearWrong = () => {
    if (tip?.kind !== 'wrong') return
    const nextValues = values.map((v, i) => (tip.cells.includes(i) ? 0 : v))
    update({ values: nextValues, notes })
  }

  const undo = () => {
    const prev = history.at(-1)
    if (!prev) return
    setHistory((h) => h.slice(0, -1))
    setGame({ ...game, ...prev })
    setTip(null)
  }

  const level = LEVELS.find((l) => l.id === game.difficulty)

  return (
    <main className="screen checkin game-screen">
      <div className="game-top">
        <button type="button" className="link-button" onClick={onBack}>
          ← Back
        </button>
        <span className="muted">{level ? `${level.name} sudoku` : 'Sudoku'}</span>
        <button type="button" className="link-button" onClick={() => setChoosing(true)}>
          New
        </button>
      </div>

      <div className={`sudoku${won ? ' won' : ''}`} role="grid" aria-label="Sudoku grid">
        {values.map((v, i) => {
          const sel = selected !== null
          const peer = sel && PEERS[selected].includes(i)
          const same = sel && v !== 0 && v === selValue
          const cls = [
            'sd-cell',
            puzzle[i] ? 'given' : v ? 'mine' : '',
            i === selected ? 'selected' : peer ? 'peer' : '',
            same && i !== selected ? 'same' : '',
            bad.has(i) && !puzzle[i] ? 'clash' : '',
            tip?.kind === 'wrong' && tip.cells.includes(i) ? 'hint-wrong' : '',
            tip?.kind === 'teach' && tip.focus === i ? 'hint-focus' : '',
            tip?.kind === 'teach' && tip.focus !== i && tip.related.includes(i) ? 'hint-related' : '',
            tip?.kind === 'teach' && tip.region.includes(i) ? 'hint-region' : '',
            Math.floor(i / 9) % 3 === 2 && i < 72 ? 'edge-b' : '',
            i % 3 === 2 && i % 9 !== 8 ? 'edge-r' : '',
          ]
            .filter(Boolean)
            .join(' ')
          return (
            <button
              key={i}
              type="button"
              className={cls}
              style={won ? { animationDelay: `${(Math.floor(i / 9) + (i % 9)) * 35}ms` } : undefined}
              onClick={() => {
                setSelected(i)
                setTip(null)
              }}
              aria-label={`Row ${Math.floor(i / 9) + 1}, column ${(i % 9) + 1}${v ? `, ${v}` : ', empty'}`}
            >
              {v ? (
                v
              ) : notes[i].length ? (
                <span className="sd-notes">
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                    <span key={n}>{notes[i].includes(n) ? n : ''}</span>
                  ))}
                </span>
              ) : null}
            </button>
          )
        })}
      </div>

      {won ? (
        <section className="card center-text game-won">
          <p className="game-won-emoji" aria-hidden="true">
            💜
          </p>
          <h2>You did it</h2>
          <p className="muted">
            {game.hints === 0 ? 'Every number, all on your own.' : 'Finished. Asking for a little help is part of it too.'}
          </p>
          <button type="button" className="primary" onClick={() => setChoosing(true)}>
            Another one
          </button>
        </section>
      ) : (
        <>
          {tip?.kind === 'wrong' && (
            <section className="card sd-tip" aria-live="polite">
              <strong>
                {tip.cells.length === 1 ? 'This square doesn’t fit yet' : `${tip.cells.length} squares don’t fit yet`}
              </strong>
              <p className="muted">They’re ringed in orange. Easy to do, and easy to fix.</p>
              <div className="sd-tip-actions">
                <button type="button" className="primary-small" onClick={clearWrong}>
                  Clear {tip.cells.length === 1 ? 'it' : 'them'}
                </button>
                <button type="button" className="link-button" onClick={() => setTip(null)}>
                  I’ll look
                </button>
              </div>
            </section>
          )}
          {tip?.kind === 'teach' && (
            <section className="card sd-tip" aria-live="polite">
              <strong>💡 {tip.label}</strong>
              <p className="muted">{tip.explanation}</p>
              <div className="sd-tip-actions">
                {tip.place && (
                  <button type="button" className="primary-small" onClick={fillHint}>
                    Fill in {tip.place.value}
                  </button>
                )}
                <button type="button" className="link-button" onClick={() => setTip(null)}>
                  Got it
                </button>
              </div>
            </section>
          )}
          <div className="game-tools">
            <button type="button" onClick={undo} disabled={!history.length}>
              <span aria-hidden="true">↶</span>Undo
            </button>
            <button type="button" onClick={erase}>
              <span aria-hidden="true">⌫</span>Erase
            </button>
            <button type="button" onClick={() => setNoteMode((m) => !m)} aria-pressed={noteMode}>
              <span aria-hidden="true">✎</span>Notes {noteMode ? 'on' : 'off'}
            </button>
            <button type="button" onClick={hint} aria-pressed={tip !== null}>
              <span aria-hidden="true">💡</span>Hint
            </button>
          </div>
          <div className={`sd-pad${noteMode ? ' notes' : ''}`}>
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
              <button key={n} type="button" onClick={() => press(n)} disabled={counts[n] >= 9 && !noteMode}>
                {n}
              </button>
            ))}
          </div>
        </>
      )}
    </main>
  )
}
