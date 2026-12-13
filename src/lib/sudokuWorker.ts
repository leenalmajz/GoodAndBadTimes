/// <reference lib="webworker" />
// Generates sudoku off the main thread: harder levels can take a second or two on a phone.
import { analyze, generate, getUniqueSolution, type Difficulty } from 'sudoku-core'

self.onmessage = (e: MessageEvent<{ difficulty: Difficulty }>) => {
  const { difficulty } = e.data
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const board = generate(difficulty, { timeoutMs: 20_000 })
      const solution = getUniqueSolution(board)
      // generate() promises a unique, correctly rated puzzle; check anyway before showing it.
      if (!solution || analyze(board).difficulty !== difficulty) continue
      self.postMessage({ puzzle: board.map((v) => v ?? 0), solution })
      return
    } catch {
      // Ran out of time; try again.
    }
  }
  self.postMessage({ error: 'Could not make a puzzle' })
}
