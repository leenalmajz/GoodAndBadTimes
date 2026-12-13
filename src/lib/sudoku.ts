/** Sudoku helpers. Puzzles come from sudoku-core in sudokuWorker.ts. */
import type { Difficulty } from 'sudoku-core'

export type Grid = number[] // 81 cells, 0 = empty
export type { Difficulty }

/** sudoku-core rates puzzles L1–L10 by the hardest technique a person needs. */
export const LEVELS: { id: Difficulty; name: string; sub: string }[] = [
  { id: 'L1', name: 'Breeze', sub: 'Just fill in the last gaps' },
  { id: 'L2', name: 'Gentle', sub: 'Find the one place a number can go' },
  { id: 'L3', name: 'Easy', sub: 'Find the one number a square can take' },
  { id: 'L4', name: 'Steady', sub: 'A little more looking around' },
  { id: 'L5', name: 'Medium', sub: 'Pencil notes start to help' },
  { id: 'L6', name: 'Tricky', sub: 'Pairs and patterns in your notes' },
  { id: 'L7', name: 'Hard', sub: 'Needs a few clever tricks' },
  { id: 'L8', name: 'Very hard', sub: 'For when you want to get lost in it' },
  { id: 'L9', name: 'Expert', sub: 'Long chains of reasoning' },
  { id: 'L10', name: 'Fiendish', sub: 'The hardest there is' },
]

const row = (i: number) => Math.floor(i / 9)
const col = (i: number) => i % 9
const box = (i: number) => Math.floor(row(i) / 3) * 3 + Math.floor(col(i) / 3)

/** Indices of the 20 cells that share a row, column or box with cell i. */
export const PEERS: number[][] = Array.from({ length: 81 }, (_, i) => {
  const out: number[] = []
  for (let j = 0; j < 81; j++) {
    if (j !== i && (row(j) === row(i) || col(j) === col(i) || box(j) === box(i))) out.push(j)
  }
  return out
})

/** Cells whose value clashes with a peer. */
export function conflicts(g: Grid): Set<number> {
  const out = new Set<number>()
  for (let i = 0; i < 81; i++) {
    if (g[i] && PEERS[i].some((j) => g[j] === g[i])) out.add(i)
  }
  return out
}

/** Makes a puzzle and its solution in a background worker. */
export function makeSudoku(difficulty: Difficulty): Promise<{ puzzle: Grid; solution: Grid }> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./sudokuWorker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (e: MessageEvent<{ puzzle: Grid; solution: Grid } | { error: string }>) => {
      if ('error' in e.data) reject(new Error(e.data.error))
      else resolve(e.data)
      worker.terminate()
    }
    worker.onerror = (e) => {
      reject(new Error(e.message))
      worker.terminate()
    }
    worker.postMessage({ difficulty })
  })
}
