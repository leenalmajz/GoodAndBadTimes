/** Sudoku generation: a random solved grid, then cells removed while the puzzle keeps exactly one solution. */

export type Grid = number[] // 81 cells, 0 = empty
export type Difficulty = 'easy' | 'medium' | 'hard'

export const GIVENS: Record<Difficulty, number> = { easy: 40, medium: 32, hard: 26 }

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

function shuffle<T>(a: T[]): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

function candidates(g: Grid, i: number): number[] {
  const used = new Set(PEERS[i].map((j) => g[j]))
  const out: number[] = []
  for (let n = 1; n <= 9; n++) if (!used.has(n)) out.push(n)
  return out
}

/** Counts solutions up to `limit`, filling the most constrained cell first. */
function countSolutions(g: Grid, limit: number): number {
  let best = -1
  let bestCands: number[] = []
  for (let i = 0; i < 81; i++) {
    if (g[i]) continue
    const c = candidates(g, i)
    if (c.length === 0) return 0
    if (best === -1 || c.length < bestCands.length) {
      best = i
      bestCands = c
      if (c.length === 1) break
    }
  }
  if (best === -1) return 1
  let total = 0
  for (const n of bestCands) {
    g[best] = n
    total += countSolutions(g, limit - total)
    g[best] = 0
    if (total >= limit) break
  }
  return total
}

function fill(g: Grid): boolean {
  const i = g.indexOf(0)
  if (i === -1) return true
  for (const n of shuffle(candidates(g, i))) {
    g[i] = n
    if (fill(g)) return true
  }
  g[i] = 0
  return false
}

export function generateSudoku(difficulty: Difficulty): { puzzle: Grid; solution: Grid } {
  const solution: Grid = Array(81).fill(0)
  fill(solution)
  const puzzle = [...solution]
  let filled = 81
  for (const i of shuffle([...Array(81).keys()])) {
    if (filled <= GIVENS[difficulty]) break
    const keep = puzzle[i]
    puzzle[i] = 0
    if (countSolutions([...puzzle], 2) !== 1) puzzle[i] = keep
    else filled--
  }
  return { puzzle, solution }
}

/** Cells whose value clashes with a peer. */
export function conflicts(g: Grid): Set<number> {
  const out = new Set<number>()
  for (let i = 0; i < 81; i++) {
    if (g[i] && PEERS[i].some((j) => g[j] === g[i])) out.add(i)
  }
  return out
}
