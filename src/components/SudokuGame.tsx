import { useEffect, useState } from 'react'
import { conflicts, generateSudoku, PEERS, type Difficulty, type Grid } from '../lib/sudoku'

type Saved = {
  difficulty: Difficulty
  puzzle: Grid
  solution: Grid
  values: Grid
  notes: number[][] // pencil marks per cell
  hints: number
}

const KEY = 'pc-sudoku'
const LEVELS: { id: Difficulty; name: string; sub: string }[] = [
  { id: 'easy', name: 'Gentle', sub: 'Lots of numbers to start from' },
  { id: 'medium', name: 'Medium', sub: 'A bit more thinking' },
  { id: 'hard', name: 'Tricky', sub: 'For when you want to get lost in it' },
]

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

  useEffect(() => {
    if (game) localStorage.setItem(KEY, JSON.stringify(game))
  }, [game])

  const start = (difficulty: Difficulty) => {
    const { puzzle, solution } = generateSudoku(difficulty)
    setGame({ difficulty, puzzle, solution, values: [...puzzle], notes: Array.from({ length: 81 }, () => []), hints: 0 })
    setHistory([])
    setSelected(null)
    setNoteMode(false)
    setChoosing(false)
  }

  if (choosing || !game) {
    return (
      <main className="screen checkin">
        <button type="button" className="link-button back" onClick={game ? () => setChoosing(false) : onBack}>
          ← Back
        </button>
        <section>
          <h1>Sudoku</h1>
          <p className="muted">Pick how much of a puzzle you want. You can stop any time, it’ll be here when you come back.</p>
        </section>
        <div className="pattern-list">
          {LEVELS.map((l) => (
            <button key={l.id} type="button" className="pattern-option" onClick={() => start(l.id)}>
              <strong>{l.name}</strong>
              <span className="pattern-when">{l.sub}</span>
            </button>
          ))}
        </div>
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
    const nextValues = [...values]
    nextValues[selected] = values[selected] === n ? 0 : n
    // Placing a number clears that pencil mark from its row, column and box.
    const nextNotes = notes.map((cell, i) =>
      i === selected ? [] : PEERS[selected].includes(i) ? cell.filter((x) => x !== n) : cell,
    )
    update({ values: nextValues, notes: nextNotes })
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
    // Fix the selected cell if it's empty or wrong, otherwise the first empty or wrong cell.
    const wrong = (i: number) => values[i] !== game.solution[i]
    const i = selected !== null && wrong(selected) ? selected : values.findIndex((_, k) => wrong(k))
    if (i === -1) return
    const nextValues = [...values]
    nextValues[i] = game.solution[i]
    const nextNotes = [...notes]
    nextNotes[i] = []
    update({ values: nextValues, notes: nextNotes }, { hints: game.hints + 1 })
    setSelected(i)
  }

  const undo = () => {
    const prev = history.at(-1)
    if (!prev) return
    setHistory((h) => h.slice(0, -1))
    setGame({ ...game, ...prev })
  }

  const level = LEVELS.find((l) => l.id === game.difficulty)

  return (
    <main className="screen checkin game-screen">
      <div className="game-top">
        <button type="button" className="link-button" onClick={onBack}>
          ← Back
        </button>
        <span className="muted">{level?.name} sudoku</span>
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
              onClick={() => setSelected(i)}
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
            <button type="button" onClick={hint}>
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
