/// <reference lib="webworker" />
// Makes nonograms off the main thread with monkey-nonogram, so big grids never freeze the screen.
import { Creator } from 'monkey-nonogram/src/creator.js'
import { lineSolvable, type Cell, type Nonogram } from './nonogram'

// Around 70% filled, the library finds a logic-solvable 30×30 in milliseconds; sparser grids can take seconds.
const DENSITY = 0.7

self.onmessage = (e: MessageEvent<{ size: number }>) => {
  const n = e.data.size
  for (;;) {
    const p = new Creator().createRandom(n, n, DENSITY - 0.02 + Math.random() * 0.04)
    const hints = (h: number[][]) => h.map((line) => line.filter((v) => v > 0))
    const puzzle: Nonogram = {
      size: n,
      solution: p.cells.map((c) => (c.solution === 1 ? 1 : 0)) as Cell[],
      rows: hints(p.rowHints),
      cols: hints(p.columnHints),
    }
    // Double-check: every line has a clue, and it solves line by line to exactly one picture.
    if (puzzle.rows.every((r) => r.length) && puzzle.cols.every((c) => c.length) && lineSolvable(puzzle)) {
      self.postMessage(puzzle)
      return
    }
  }
}
