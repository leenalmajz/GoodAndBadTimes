import { Armchair } from 'lucide-react'
import { type CSSProperties, type ReactNode, memo, useEffect, useRef } from 'react'
import { CharacterFigure } from '../Characters'
import { KernelShape } from '../Kernel'
import { Arm, BookPile, Hand, INK, Mug, RattanChair, WoodenChair } from './Props'
import { SEATS, TABLES, frontPath, tableOf } from './seats'

/*
 * The study rooms, each seen from three places. Behind everything is a painting of the room (by day, with the lamps lit
 * at night, and dark); the characters, their table and what's on it are drawn in front.
 * You and Across are 900 × 900, cut to the screen from the middle: what matters sits between x 245 and 655 (a phone) and
 * above y 660 (the timer); behind them is the part of the painting around the seat. The Room is the whole painting,
 * 1344 × 756, moved so that our table is in view. Only whole layers move, so the phone never has to redraw a room.
 */

export type StudyRoomName = 'library' | 'cafe'
export type StudyView = 'me' | 'across' | 'room'
export type Person = { character: number; accessory: string | null }
type Light = 'day' | 'lit' | 'dark'

type SceneProps = {
  room: StudyRoomName
  view: StudyView
  /** Where I sit (seats.ts). */
  seat: number
  night: boolean
  rain: boolean
  lamps: boolean
  me: Person
  /** Who sits across, or null: an empty chair. */
  buddy: Person | null
  /** The time left, on the laptop. */
  clock: string
  label: string
}

const PAINTINGS = import.meta.glob<string>('../../assets/study/*.webp', { eager: true, query: '?url', import: 'default' })
const painting = (room: StudyRoomName, what: Light | `${Light}-soft` | 'rain') => PAINTINGS[`../../assets/study/${room}-${what}.webp`]

function Layer({ className = '', wide = false, children }: { className?: string; wide?: boolean; children: ReactNode }) {
  return (
    <svg
      className={`scene-layer ${className}`}
      viewBox={wide ? '0 0 1344 756' : '0 0 900 900'}
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      {children}
    </svg>
  )
}

/** The rain, only on the glass of the windows. */
function Rain({ room, part }: { room: StudyRoomName; part?: [number, number, number] }) {
  const style: Record<string, string> = { '--glass': `url("${painting(room, 'rain')}")` }
  if (part) {
    const [x, y, size] = part
    style['--glass-size'] = `${(1344 / size) * 100}% ${(756 / size) * 100}%`
    style['--glass-at'] = `${(x / (1344 - size)) * 100}% ${(y / (756 - size)) * 100}%`
  }
  return (
    <div className={part ? 'scene-rain part' : 'scene-rain'} aria-hidden="true" style={style as CSSProperties}>
      <i />
    </div>
  )
}

/** A part of the painting, a little out of focus, behind someone at a table. */
const Backdrop = memo(function Backdrop({ room, light, part, glow }: { room: StudyRoomName; light: Light; part: [number, number, number]; glow: boolean }) {
  const [x, y, size] = part
  return (
    <svg className="scene-layer" viewBox={`${x} ${y} ${size} ${size}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <image href={painting(room, `${light}-soft`)} width="1344" height="756" />
      {glow && <Lamps room={room} />}
    </svg>
  )
})

// ---------- The table in front ----------

/** A wooden table from side to side, or a round marble one with a brass edge. */
function TableTop({ room, y, edge }: { room: StudyRoomName; y: number; edge: number }) {
  if (room === 'library') {
    return (
      <>
        <linearGradient id="study-wood" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#c98a4e" />
          <stop offset="1" stopColor="#a56a38" />
        </linearGradient>
        <rect y={y} width="900" height={900 - y} fill="url(#study-wood)" />
        <g fill="none" stroke="#8f5a2e" strokeOpacity="0.55" strokeWidth="2.2" strokeLinecap="round">
          <path d={`M0 ${y + 22}Q180 ${y + 14} 330 ${y + 24}M420 ${y + 14}Q600 ${y + 24} 900 ${y + 12}M0 ${y + 54}Q120 ${y + 62} 250 ${y + 52}M590 ${y + 50}Q720 ${y + 62} 900 ${y + 48}M60 ${y + 92}Q240 ${y + 82} 380 ${y + 94}M520 ${y + 100}Q700 ${y + 88} 860 ${y + 100}`} />
          <path d={`M640 ${y + 72}q34 -12 68 0q-34 12 -68 0M150 ${y + 36}q26 -9 52 0q-26 9 -52 0`} />
        </g>
        <path d={`M0 ${y + 4}H900`} stroke="#e9b577" strokeWidth="4" />
        <path d={`M0 ${y}H900`} stroke={INK} strokeWidth="3" />
        <rect y={edge} width="900" height={900 - edge} fill="#6f3f20" stroke={INK} strokeWidth="3" />
        <path d={`M0 ${edge + 6}H900`} stroke="#a56a38" strokeWidth="5" />
      </>
    )
  }
  const ry = (edge - y) / 2
  const cy = y + ry
  return (
    <>
      <linearGradient id="study-marble" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#fffdf7" />
        <stop offset="1" stopColor="#dfd6c9" />
      </linearGradient>
      <path d={`M424 ${edge}V900H476V${edge}Z`} fill="#2e2a2c" stroke={INK} strokeWidth="3" />
      <g stroke={INK} strokeWidth="3">
        <ellipse cx="450" cy={cy + 20} rx="372" ry={ry} fill="#a87f3c" />
        <ellipse cx="450" cy={cy + 10} rx="372" ry={ry} fill="#d9b25f" strokeWidth="1.6" />
        <ellipse cx="450" cy={cy} rx="370" ry={ry} fill="url(#study-marble)" />
      </g>
      <g fill="none" stroke="#a79c92" strokeOpacity="0.55" strokeLinecap="round" strokeWidth="2.2">
        <path d={`M140 ${cy - 6}Q200 ${cy - 26} 236 ${cy - 8}T330 ${cy - 22}M210 ${cy - 16}Q226 ${cy + 14} 270 ${cy + 22}M560 ${cy - ry * 0.7}Q620 ${cy - ry * 0.4} 668 ${cy - ry * 0.45}T780 ${cy - 6}M668 ${cy - ry * 0.45}Q676 ${cy + 6} 720 ${cy + 20}M330 ${cy + ry * 0.7}Q440 ${cy + ry * 0.5} 590 ${cy + ry * 0.72}`} />
      </g>
    </>
  )
}

/** The café's green wall, under the table. */
const Panelling = ({ y }: { y: number }) => <path d={`M0 ${y}H900V900H0Z`} fill="#7f8a66" stroke={INK} strokeWidth="3" />

/** In front of me: my arms, a notebook, and the back of my laptop. */
const MyDesk = memo(function MyDesk({ room, character }: { room: StudyRoomName; character: number }) {
  return (
    <Layer className="scene-front">
      {room === 'cafe' && <Panelling y={740} />}
      <TableTop y={552} edge={room === 'library' ? 690 : 740} room={room} />
      <ellipse cx="452" cy="676" rx="150" ry="12" fill={INK} fillOpacity="0.22" />
      <g stroke={INK} strokeWidth="3" strokeLinejoin="round">
        <path d="M338 578L350 540Q402 530 450 546Q498 530 550 540L562 578Q500 566 450 582Q400 566 338 578Z" fill="#fff8e8" />
        <path d="M450 546V582" />
        <path d="M368 552Q404 545 436 555M366 562Q404 555 436 565M466 555Q500 545 532 552" stroke="#a99bc4" strokeWidth="2.4" fill="none" />
      </g>
      <Arm character={character} d="M356 474Q318 520 352 548" hand={[386, 552]} />
      <Arm character={character} d="M544 474Q582 520 548 548" hand={[514, 552]} />
      <path d="M394 556L412 512" stroke={INK} strokeWidth="9" strokeLinecap="round" />
      <path d="M394 556L412 512" stroke="#ffd54a" strokeWidth="4.5" strokeLinecap="round" />
      <g stroke={INK} strokeWidth="3.4" strokeLinejoin="round">
        <path d="M352 566Q352 556 362 556H538Q548 556 548 566L554 668H346Z" fill="#b5afb9" />
        <path d="M334 668H566L560 680H340Z" fill="#d3cdd3" />
      </g>
      <g transform="translate(450 612) scale(1.25)">
        <KernelShape />
      </g>
      <Mug x={288} y={636} s={0.95} fill={room === 'library' ? '#f3ead8' : '#fffdf7'} />
      <BookPile x={612} y={650} colors={['#355c6b', '#a4553b', '#4d5f3f']} />
    </Layer>
  )
})

/** Across from me: their arms and book when someone's there, and my laptop, open, with the timer. */
const TheirDesk = memo(function TheirDesk({ room, character }: { room: StudyRoomName; character: number | null }) {
  return (
    <Layer className="scene-front">
      {room === 'cafe' && <Panelling y={700} />}
      <TableTop y={458} edge={860} room={room} />
      {character !== null && (
        <>
          <Arm character={character} d="M372 398Q338 432 366 454" />
          <Arm character={character} d="M528 398Q562 432 534 454" />
          <g stroke={INK} strokeWidth="3" strokeLinejoin="round">
            <path d="M382 396L388 392V462Q420 452 450 468Q480 452 512 462V392L518 396V470Q482 462 450 478Q418 462 382 470Z" fill="#a4553b" />
            <path d="M388 398Q420 388 450 402Q480 388 512 398V464Q480 454 450 470Q420 454 388 464Z" fill="#8a3f4a" />
            <path d="M450 402V470" />
            <path d="M470 418L496 412M470 430L496 424" stroke="#e8c07a" strokeWidth="3.5" strokeLinecap="round" />
          </g>
          <Hand character={character} at={[384, 440]} />
          <Hand character={character} at={[516, 440]} />
        </>
      )}
      <g stroke={INK} strokeWidth="2.8" strokeLinejoin="round">
        <path d="M262 528L320 516L332 558L272 572Z" fill="#fff8e8" />
        <path d="M278 536L314 528M281 547L317 539M284 558L308 552" stroke="#a99bc4" strokeWidth="2.6" strokeLinecap="round" />
      </g>
      <Mug x={618} y={556} s={0.92} fill={room === 'library' ? '#cfe3da' : '#fffdf7'} />
      <ellipse cx="450" cy="740" rx="180" ry="14" fill={INK} fillOpacity="0.22" />
      <g stroke={INK} strokeWidth="3.6" strokeLinejoin="round">
        <rect x="318" y="488" width="264" height="162" rx="12" fill="#4a4046" />
        <rect x="330" y="500" width="240" height="140" rx="5" fill="#f4f0ff" />
        <path d="M312 650H588L612 742H288Z" fill="#d3cdd3" />
        <path d="M326 660H574L586 706H314Z" fill="#4a4046" strokeWidth="2.4" />
        <path d="M322 676H578M318 692H582M360 660L352 706M400 660L396 706M440 660L438 706M480 660V706M520 660L524 706" strokeWidth="1.8" stroke="#77696f" />
      </g>
    </Layer>
  )
})

// ---------- The whole room ----------

/** What's on our table in the painting: my laptop, their book, and our mugs on the outside. */
const RoomThings = memo(function RoomThings({ room, seat, buddy }: { room: StudyRoomName; seat: number; buddy: boolean }) {
  const { x, y, s } = tableOf(room, seat).things
  const side = seat & 1
  const mug = (at: number) => x[at] + (at ? 40 : -40) * s
  return (
    <Layer wide className="scene-front">
      <Mug x={mug(side)} y={y + 2} s={0.36 * s} fill="#fffdf7" />
      <g transform={`translate(${x[side]} ${y}) scale(${s})`} stroke={INK} strokeWidth="1.8" strokeLinejoin="round">
        <path d="M-23 -28H23L25 0H-25Z" fill="#b5afb9" />
        <path d="M-29 0H29L27 4H-27Z" fill="#d3cdd3" />
        <g transform="translate(0 -14) scale(0.36)">
          <KernelShape />
        </g>
      </g>
      {buddy && (
        <>
          <Mug x={mug(1 - side)} y={y + 2} s={0.36 * s} fill="#e9b7c6" />
          <g transform={`translate(${x[1 - side]} ${y}) scale(${s})`} stroke={INK} strokeWidth="1.8" strokeLinejoin="round">
            <path d="M-26 -9Q-12 -15 0 -8Q12 -15 26 -9L30 5Q14 -1 0 6Q-14 -1 -30 5Z" fill="#fff8e8" />
            <path d="M0 -8V6" />
          </g>
        </>
      )}
    </Layer>
  )
})

// ---------- Light ----------

/** Lamps by day: a soft glow. At night their light is in the painting. */
const LAMPS: Record<StudyRoomName, [number, number, number][]> = {
  library: [[362, 118, 90], [983, 118, 90]],
  cafe: [[416, 218, 60], [634, 238, 60], [955, 203, 70], [1015, 220, 70], [1207, 173, 80]],
}

function Lamps({ room }: { room: StudyRoomName }) {
  return (
    <>
      <radialGradient id="study-glow">
        <stop offset="0" stopColor="#ffe3a0" stopOpacity="0.75" />
        <stop offset="0.45" stopColor="#ffc86a" stopOpacity="0.25" />
        <stop offset="1" stopColor="#ffb84a" stopOpacity="0" />
      </radialGradient>
      {LAMPS[room].map(([x, y, r]) => (
        <circle key={x} cx={x} cy={y} r={r} fill="url(#study-glow)" />
      ))}
    </>
  )
}

/** Three puffs above a mug. */
function Steam({ x, y }: { x: number; y: number }) {
  return (
    <Layer className="scene-steam">
      <path
        d={`M${x - 9} ${y}q-7 -12 0 -22t0 -20M${x + 7} ${y - 4}q-7 -12 0 -22t0 -20`}
        stroke="#fff"
        strokeWidth="4"
        strokeLinecap="round"
        fill="none"
        opacity="0.6"
      />
    </Layer>
  )
}

/** Someone at a place in the scene. Only the whole layer moves (breathing, or a stretch in the break). */
const Sitting = memo(function Sitting({
  who,
  x,
  y,
  s,
  wide = false,
  late = false,
}: {
  who: Person
  x: number
  y: number
  s: number
  wide?: boolean
  late?: boolean
}) {
  return (
    <Layer wide={wide} className={late ? 'scene-front scene-person late' : 'scene-front scene-person'}>
      <g transform={`translate(${x} ${y}) scale(${s})`}>
        <CharacterFigure character={who.character} accessory={who.accessory} />
      </g>
    </Layer>
  )
})

type RoomProps = {
  room: StudyRoomName
  seat: number
  light: Light
  glow: boolean
  rain: boolean
  /** Null: nobody sits down yet. */
  me: Person | null
  buddy: Person | null
  children?: ReactNode
}

/** The whole painting, with us at our table. */
function RoomStage({ room, seat, light, glow, rain, me, buddy, children }: RoomProps) {
  const table = tableOf(room, seat)
  const side = seat & 1
  const y = table.edge + 1 - 61 * table.s
  return (
    <div className="scene-stage" style={{ '--x': (table.x[0] + table.x[1]) / 2 / 1344 } as CSSProperties}>
      <img className="scene-layer" src={painting(room, light)} alt="" />
      {rain && <Rain room={room} />}
      {me && (
        <>
          <Sitting who={me} x={table.x[side]} y={y} s={table.s} wide />
          {buddy && <Sitting who={buddy} x={table.x[1 - side]} y={y} s={table.s} wide late />}
          {/* The table and what's before it once more, in front of us. */}
          <img className="scene-layer" src={painting(room, light)} alt="" style={{ clipPath: frontPath(table.front) }} />
          <RoomThings room={room} seat={seat} buddy={buddy !== null} />
        </>
      )}
      {glow && (
        <Layer wide>
          <Lamps room={room} />
        </Layer>
      )}
      {children}
    </div>
  )
}

const lightOf = (night: boolean, lamps: boolean): Light => (!night ? 'day' : lamps ? 'lit' : 'dark')

type PickerProps = Pick<SceneProps, 'room' | 'seat' | 'night' | 'rain' | 'lamps' | 'buddy'> & { me: Person | null; onPick: (seat: number) => void }

/** The whole room with a button on every free seat. On a phone it's wider than the screen and scrolls sideways. */
export function SeatPicker({ room, seat, night, rain, lamps, me, buddy, onPick }: PickerProps) {
  const scroller = useRef<HTMLDivElement>(null)
  // Start at the seat I had.
  useEffect(() => {
    const el = scroller.current
    if (el) el.scrollLeft = (tableOf(room, seat).x[seat & 1] / 1344) * el.scrollWidth - el.clientWidth / 2
  }, [room, seat])

  return (
    <div className="scene picking" key={room} data-light={lightOf(night, lamps)} ref={scroller}>
      <RoomStage room={room} seat={seat} light={lightOf(night, lamps)} glow={!night && lamps} rain={rain} me={me} buddy={buddy}>
        {SEATS.filter((n) => !me || (n !== seat && !(buddy && n === (seat ^ 1)))).map((n) => {
          const table = TABLES[room][n >> 1]
          return (
            <button
              key={n}
              type="button"
              className="study-seat"
              aria-label={`${table.name}, ${n & 1 ? 'right' : 'left'} seat`}
              style={{ left: `${(table.x[n & 1] / 1344) * 100}%`, top: `${(table.button / 756) * 100}%` }}
              onClick={() => onPick(n)}
            >
              <Armchair size={20} aria-hidden="true" />
            </button>
          )
        })}
      </RoomStage>
    </div>
  )
}

export function StudyScene({ room, view, seat, night, rain, lamps, me, buddy, clock, label }: SceneProps) {
  const light = lightOf(night, lamps)
  const glow = !night && lamps
  const Chair = room === 'library' ? WoodenChair : RattanChair

  // The room's two paintings, so that switching views doesn't start with an empty picture.
  useEffect(() => {
    for (const what of [light, `${light}-soft`] as const) new Image().src = painting(room, what)
  }, [room, light])

  const part = tableOf(room, seat)[view === 'across' ? 'across' : 'me']
  return (
    <div className="scene" key={`${room}-${view}-${seat}`} data-view={view} data-light={light}>
      {view === 'room' ? (
        <RoomStage room={room} seat={seat} light={light} glow={glow} rain={rain} me={me} buddy={buddy} />
      ) : (
        <>
          <Backdrop room={room} light={light} part={part} glow={glow} />
          {rain && <Rain room={room} part={part} />}
        </>
      )}
      {view === 'me' && (
        <>
          <Layer className="scene-front">
            <Chair x={450} y={556} s={2.1} />
          </Layer>
          <Sitting who={me} x={450} y={362} s={2.5} />
          <MyDesk room={room} character={me.character} />
          <Steam x={288} y={584} />
        </>
      )}
      {view === 'across' && (
        <>
          <Layer className="scene-front">
            <Chair x={450} y={470} s={1.75} />
          </Layer>
          {buddy && <Sitting who={buddy} x={450} y={300} s={2.1} />}
          <TheirDesk room={room} character={buddy?.character ?? null} />
          <Steam x={618} y={506} />
          <Layer>
            <text className="scene-clock" x="450" y="594" fontSize="66">
              {clock}
            </text>
            <text className="scene-clock-label" x="450" y="534" fontSize="19">
              {label}
            </text>
          </Layer>
        </>
      )}
    </div>
  )
}
