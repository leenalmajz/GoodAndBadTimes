// The library ships untyped ES modules. Only the parts used by the nonogram worker are declared.
declare module 'monkey-nonogram/src/creator.js' {
  export class Creator {
    createRandom(
      width: number,
      height: number,
      density?: number,
    ): {
      width: number
      height: number
      cells: { index: number; solution: 0 | 1 | null }[]
      rowHints: number[][]
      columnHints: number[][]
    }
  }
}
