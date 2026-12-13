import { useState } from 'react'
import { NonogramGame } from './NonogramGame'
import { SudokuGame } from './SudokuGame'

type Game = 'sudoku' | 'nonogram'

export function MiniGames({ onBack }: { onBack: () => void }) {
  const [game, setGame] = useState<Game | null>(null)

  if (game === 'sudoku') return <SudokuGame onBack={() => setGame(null)} />
  if (game === 'nonogram') return <NonogramGame onBack={() => setGame(null)} />

  return (
    <main className="screen checkin">
      <button type="button" className="link-button back" onClick={onBack}>
        ← Back
      </button>
      <section>
        <h1>Mini games</h1>
        <p className="muted">Something quiet for your mind to hold onto. No timer, no score, take as long as you like.</p>
      </section>
      <div className="game-list">
        <button type="button" className="game-card" onClick={() => setGame('sudoku')}>
          <span className="game-art sudoku-art" aria-hidden="true">
            {[5, 0, 3, 0, 7, 0, 9, 0, 1].map((n, i) => (
              <span key={i}>{n || ''}</span>
            ))}
          </span>
          <span className="game-text">
            <strong>Sudoku</strong>
            <span className="muted">Fill the grid so every row, column and box has 1 to 9</span>
          </span>
        </button>
        <button type="button" className="game-card" onClick={() => setGame('nonogram')}>
          <span className="game-art nono-art" aria-hidden="true">
            {'.#.#.##########.###...#..'.split('').map((c, i) => (
              <span key={i} className={c === '#' ? 'on' : ''} />
            ))}
          </span>
          <span className="game-text">
            <strong>Nonogram</strong>
            <span className="muted">Use the number clues to colour in the grid, from 10×10 up to 30×30</span>
          </span>
        </button>
      </div>
    </main>
  )
}
