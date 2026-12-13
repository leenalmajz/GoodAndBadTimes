/** Nonograms: pictures and random grids, kept only when they can be solved line by line without guessing. */

export type Cell = 0 | 1 // 1 = filled
export type NonoSize = 5 | 10 | 15
export type Nonogram = { size: number; solution: Cell[]; rows: number[][]; cols: number[][]; name?: string; emoji?: string }

/** Hand-drawn pictures. `#` is filled. */
const PICTURES: { name: string; emoji: string; art: string[] }[] = [
  { name: 'a heart', emoji: '💜', art: ['.#.#.', '#####', '#####', '.###.', '..#..'] },
  { name: 'an umbrella', emoji: '☂️', art: ['.###.', '#####', '..#..', '..#..', '.##..'] },
  { name: 'a little house', emoji: '🏠', art: ['..#..', '.###.', '#####', '.#.#.', '.###.'] },
  { name: 'a tree', emoji: '🌳', art: ['.###.', '#####', '.###.', '..#..', '.###.'] },
  { name: 'a cup of tea', emoji: '🍵', art: ['.#.#.', '####.', '#####', '####.', '.##..'] },
  { name: 'a sparkle', emoji: '✨', art: ['..#..', '.###.', '#####', '.###.', '..#..'] },
  {
    name: 'a purple corn',
    emoji: '🌽',
    art: [
      '....##....',
      '...####...',
      '...####...',
      '...####...',
      '...####...',
      '#..####..#',
      '##.####.##',
      '.##.##.##.',
      '..######..',
      '...####...',
    ],
  },
  {
    name: 'a heart',
    emoji: '💜',
    art: [
      '..........',
      '.###..###.',
      '##########',
      '##########',
      '##########',
      '.########.',
      '..######..',
      '...####...',
      '....##....',
      '..........',
    ],
  },
  {
    name: 'a cat',
    emoji: '🐱',
    art: [
      '#........#',
      '##......##',
      '###....###',
      '##########',
      '#..####..#',
      '##########',
      '####..####',
      '.###..###.',
      '..######..',
      '...####...',
    ],
  },
  {
    name: 'a mushroom',
    emoji: '🍄',
    art: [
      '...####...',
      '.##.###.#.',
      '####.#####',
      '#..######.',
      '##########',
      '..........',
      '...####...',
      '...####...',
      '...####...',
      '..######..',
    ],
  },
  {
    name: 'a moon',
    emoji: '🌙',
    art: [
      '...####...',
      '..###.....',
      '.###......',
      '####......',
      '###.......',
      '###.......',
      '####......',
      '.###......',
      '..####....',
      '...#####..',
    ],
  },
  {
    name: 'a flower',
    emoji: '🌸',
    art: [
      '...####...',
      '.##.##.##.',
      '.########.',
      '####..####',
      '####..####',
      '.########.',
      '.##.##.##.',
      '...####...',
      '....##..#.',
      '....####..',
    ],
  },
]

export function clues(line: Cell[]): number[] {
  const out: number[] = []
  let run = 0
  for (const c of line) {
    if (c) run++
    else if (run) {
      out.push(run)
      run = 0
    }
  }
  if (run) out.push(run)
  return out
}

const rowOf = (g: Cell[], n: number, r: number) => g.slice(r * n, r * n + n)
const colOf = (g: Cell[], n: number, c: number) => Array.from({ length: n }, (_, r) => g[r * n + c])

function build(solution: Cell[], size: number): Nonogram {
  return {
    size,
    solution,
    rows: Array.from({ length: size }, (_, r) => clues(rowOf(solution, size, r))),
    cols: Array.from({ length: size }, (_, c) => clues(colOf(solution, size, c))),
  }
}

/** Every way to place the clue's blocks in a line of length n. */
function arrangements(clue: number[], n: number): Cell[][] {
  const out: Cell[][] = []
  const place = (k: number, start: number, line: Cell[]) => {
    if (k === clue.length) {
      out.push(line)
      return
    }
    const rest = clue.slice(k + 1).reduce((s, b) => s + b + 1, 0)
    for (let s = start; s + clue[k] + rest <= n; s++) {
      const next = [...line]
      for (let i = s; i < s + clue[k]; i++) next[i] = 1
      place(k + 1, s + clue[k] + 1, next)
    }
  }
  place(0, 0, Array(n).fill(0) as Cell[])
  return out
}

/** True if repeated line-by-line deduction fills the whole grid (one solution, no guessing). */
export function lineSolvable(p: Nonogram): boolean {
  const n = p.size
  const known: (Cell | -1)[] = Array(n * n).fill(-1)
  const lines = [
    ...p.rows.map((clue, r) => ({ clue, idx: Array.from({ length: n }, (_, c) => r * n + c), opts: arrangements(clue, n) })),
    ...p.cols.map((clue, c) => ({ clue, idx: Array.from({ length: n }, (_, r) => r * n + c), opts: arrangements(clue, n) })),
  ]
  let changed = true
  while (changed) {
    changed = false
    for (const line of lines) {
      line.opts = line.opts.filter((o) => o.every((v, i) => known[line.idx[i]] === -1 || known[line.idx[i]] === v))
      if (line.opts.length === 0) return false
      for (let i = 0; i < n; i++) {
        if (known[line.idx[i]] !== -1) continue
        const v = line.opts[0][i]
        if (line.opts.every((o) => o[i] === v)) {
          known[line.idx[i]] = v
          changed = true
        }
      }
    }
  }
  return known.every((v) => v !== -1)
}

export const PICTURE_PUZZLES: Nonogram[] = PICTURES.map((p) => ({
  ...build(
    p.art
      .join('')
      .split('')
      .map((ch) => (ch === '#' ? 1 : 0)) as Cell[],
    p.art.length,
  ),
  name: p.name,
  emoji: p.emoji,
}))

function randomPuzzle(size: number): Nonogram {
  for (;;) {
    const density = 0.55 + Math.random() * 0.1
    const solution = Array.from({ length: size * size }, () => (Math.random() < density ? 1 : 0)) as Cell[]
    const p = build(solution, size)
    if (p.rows.every((r) => r.length) && p.cols.every((c) => c.length) && lineSolvable(p)) return p
  }
}

/** A picture of this size the player hasn't solved yet, otherwise a random solvable grid. */
export function nextNonogram(size: NonoSize, solved: string[]): Nonogram {
  const fresh = PICTURE_PUZZLES.filter((p) => p.size === size && lineSolvable(p) && !solved.includes(pictureKey(p)))
  if (fresh.length) return fresh[Math.floor(Math.random() * fresh.length)]
  return randomPuzzle(size)
}

export const pictureKey = (p: Nonogram) => p.solution.join('')

/** The grid is solved when every row and column matches its clue (any matching picture counts). */
export function isSolved(p: Nonogram, grid: Cell[]): boolean {
  const n = p.size
  const same = (a: number[], b: number[]) => a.length === b.length && a.every((v, i) => v === b[i])
  for (let i = 0; i < n; i++) {
    if (!same(clues(rowOf(grid, n, i)), p.rows[i])) return false
    if (!same(clues(colOf(grid, n, i)), p.cols[i])) return false
  }
  return true
}

export function lineDone(grid: Cell[], n: number, kind: 'row' | 'col', i: number, clue: number[]): boolean {
  const c = clues(kind === 'row' ? rowOf(grid, n, i) : colOf(grid, n, i))
  return c.length === clue.length && c.every((v, k) => v === clue[k])
}
