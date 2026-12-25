import type { StudyRoomName } from './Scenes'

/*
 * Where you can sit in the two paintings (1344 × 756): four tables in each room, two seats at each.
 * Seats are numbered 0–7, table by table, so that the seat next to mine is always `seat ^ 1` (also in convex/study.ts).
 */

type Point = [number, number]
type Square = [x: number, y: number, size: number]

export type StudyTable = {
  name: string
  /** The middle of each seat. */
  x: [number, number]
  /** Where the far edge of the table cuts us off, and how big we are there. */
  edge: number
  s: number
  /** How high the button to sit there is. */
  button: number
  /** Everything in front of us: the table's far edge, then down to the bottom of the painting. */
  front: Point[]
  /** What we put on the table: where, and how big. */
  things: { x: [number, number]; y: number; s: number }
  /** The part of the painting behind me, and behind the seat across. */
  me: Square
  across: Square
}

const straight = (y: number): Point[] => [[0, y], [1344, y]]

export const TABLES: Record<StudyRoomName, StudyTable[]> = {
  library: [
    {
      name: 'Front left table',
      x: [320, 453],
      edge: 548,
      s: 0.8,
      button: 512,
      front: straight(548),
      things: { x: [320, 453], y: 566, s: 1 },
      me: [112, 0, 560],
      across: [916, 100, 428],
    },
    {
      name: 'Front right table',
      x: [892, 1024],
      edge: 548,
      s: 0.8,
      button: 512,
      front: straight(548),
      things: { x: [892, 1024], y: 566, s: 1 },
      me: [673, 0, 560],
      across: [0, 100, 428],
    },
    {
      name: 'Back left table',
      x: [434, 527],
      edge: 502,
      s: 0.56,
      button: 450,
      front: straight(502),
      things: { x: [434, 527], y: 514, s: 0.62 },
      me: [202, 130, 380],
      across: [392, 0, 560],
    },
    {
      name: 'Back right table',
      x: [816, 910],
      edge: 502,
      s: 0.56,
      button: 450,
      front: straight(502),
      things: { x: [816, 910], y: 514, s: 0.62 },
      me: [763, 130, 380],
      across: [740, 0, 430],
    },
  ],
  cafe: [
    {
      name: 'Middle table',
      x: [634, 724],
      edge: 517,
      s: 0.7,
      button: 490,
      front: [[0, 600], [560, 600], [597, 535], [607, 525], [626, 519], [650, 516], [679, 515], [708, 516], [732, 519], [752, 526], [775, 522], [810, 522], [845, 530], [860, 600], [1344, 600]],
      things: { x: [644, 716], y: 540, s: 0.72 },
      me: [470, 100, 420],
      across: [924, 60, 420],
    },
    {
      name: 'Table by the window',
      x: [206, 300],
      edge: 543,
      s: 0.8,
      button: 505,
      front: [[0, 573], [147, 573], [160, 560], [180, 551], [210, 545], [240, 541], [270, 540], [300, 541], [330, 546], [350, 553], [361, 563], [1344, 563]],
      things: { x: [214, 296], y: 568, s: 0.85 },
      me: [0, 0, 450],
      across: [780, 100, 420],
    },
    {
      name: 'Table by the counter',
      x: [1115, 1222],
      edge: 588,
      s: 0.92,
      button: 545,
      front: [[0, 615], [1045, 615], [1055, 603], [1080, 592], [1120, 586], [1160, 585], [1200, 587], [1240, 594], [1270, 606], [1290, 625], [1344, 625]],
      things: { x: [1120, 1214], y: 614, s: 0.98 },
      me: [924, 60, 420],
      across: [0, 0, 450],
    },
    {
      name: 'Table by the door',
      x: [514, 572],
      edge: 464,
      s: 0.48,
      button: 432,
      front: [[0, 474], [486, 474], [500, 467], [520, 463], [545, 462], [570, 464], [590, 468], [1344, 468]],
      things: { x: [519, 565], y: 474, s: 0.48 },
      me: [290, 60, 420],
      across: [924, 60, 420],
    },
  ],
}

export const SEATS = [0, 1, 2, 3, 4, 5, 6, 7]
export const tableOf = (room: StudyRoomName, seat: number) => TABLES[room][seat >> 1]

/** On a computer the timer stands in the right corner, on top of these tables: then it goes to the left. */
export const isOnTheRight = (room: StudyRoomName, seat: number) => tableOf(room, seat).x[1] > 880

/** The front of a table as a clip-path. */
export const frontPath = (front: Point[]) =>
  `polygon(${[...front, [1344, 756], [0, 756]].map(([x, y]) => `${((x / 1344) * 100).toFixed(2)}% ${((y / 756) * 100).toFixed(2)}%`).join(',')})`
