import { type ReactNode, memo } from 'react'
import { CharacterFigure } from '../Characters'
import { KernelShape } from '../Kernel'
import { Arm, BookPile, ChairBack, DeskLamp, Guest, Hand, HangingLamp, INK, Mug, Shelf } from './Props'

/*
 * The study rooms, each seen from three places. Every view is a few flat drawings on top of each other, all 900 × 900
 * and cut to the screen from the middle: what matters sits between x 245 and 655 (a phone) and above y 660 (the timer).
 * Only whole layers move, so the phone never has to redraw a room.
 */

export type StudyRoomName = 'library' | 'cafe'
export type StudyView = 'me' | 'across' | 'room'
export type Person = { character: number; accessory: string | null }

type SceneProps = {
  room: StudyRoomName
  view: StudyView
  night: boolean
  rain: boolean
  lamps: boolean
  fire: boolean
  me: Person
  /** Who sits across, or null: an empty chair. */
  buddy: Person | null
  /** The time left, on the laptop. */
  clock: string
  label: string
}

function Layer({ className = '', children }: { className?: string; children: ReactNode }) {
  return (
    <svg className={`scene-layer ${className}`} viewBox="0 0 900 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      {children}
    </svg>
  )
}

// ---------- Outside ----------

const STARS = [[260, 90], [312, 190], [350, 70], [420, 150], [470, 60], [505, 210], [560, 110], [610, 180], [640, 80], [290, 260], [455, 270], [180, 140], [720, 150], [330, 330], [590, 290]]

const Sky = memo(function Sky({ night }: { night: boolean }) {
  return (
    <Layer>
      <defs>
        <linearGradient id="study-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={night ? '#101a45' : '#6db9ec'} />
          <stop offset="0.6" stopColor={night ? '#4b3f86' : '#d9f0ff'} />
        </linearGradient>
      </defs>
      <rect width="900" height="900" fill="url(#study-sky)" />
      {night ? (
        <>
          {STARS.map(([x, y]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r="2.2" fill="#fff" />
          ))}
          <circle cx="545" cy="215" r="24" fill="#fff4c2" />
        </>
      ) : (
        <g fill="#fff">
          <circle cx="545" cy="205" r="26" fill="#ffe27a" />
          <path d="M270 230q4-22 26-18q12-20 32-6q24-4 24 18q14 6 2 18h-80q-14-4-4-12z" />
          <path d="M430 280q4-18 22-14q10-16 26-4q20-4 20 14q12 6 2 14h-66q-12-4-4-10z" />
        </g>
      )}
      <path d="M0 400V340H90V300H150V350H230V310H262V280H290V310H330V345H400V300H450V270H470V300H520V340H590V305H650V350H730V290H800V340H900V400Z" fill={night ? '#231d52' : '#a9c6da'} />
    </Layer>
  )
})

// ---------- The library ----------

/** Pointed windows, as holes in the wall: where their tops start and how they arch. */
const arch = (x: number, y: number, w: number, h: number) =>
  `M${x} ${y + h}V${y + w * 0.7}Q${x + w * 0.08} ${y + w * 0.2} ${x + w / 2} ${y}Q${x + w * 0.92} ${y + w * 0.2} ${x + w} ${y + w * 0.7}V${y + h}Z`

function ArchFrame({ x, y, w, h }: { x: number; y: number; w: number; h: number }) {
  return (
    <g fill="none" stroke="#6b4226" strokeLinejoin="round">
      <path d={arch(x, y, w, h)} stroke={INK} strokeWidth="11" />
      <path d={arch(x, y, w, h)} strokeWidth="7" />
      <path d={`M${x + w / 2} ${y}V${y + h}M${x} ${y + w * 0.75}H${x + w}M${x} ${y + (h + w * 0.75) / 2}H${x + w}`} strokeWidth="3.5" />
      {/* A little coloured glass at the top. */}
      <circle cx={x + w / 2} cy={y + w * 0.42} r={w * 0.17} fill="#c78bd6" fillOpacity="0.75" strokeWidth="3" />
    </g>
  )
}

function LibraryWall({ hole = '' }: { hole?: string }) {
  return (
    <>
      <path d={`M0 0H900V900H0Z${hole}`} fill="#ecd3a2" fillRule="evenodd" />
      <path d="M0 0H900V118H0Z" fill="#a9713f" />
      <path d="M0 118H900V134H0Z" fill="#7d4e2b" stroke={INK} strokeWidth="2.5" />
      {[210, 330, 570, 690].map((x) => (
        <path key={x} d={`M${x - 11} 0H${x + 11}V118H${x - 11}Z`} fill="#7d4e2b" stroke={INK} strokeWidth="2.5" />
      ))}
    </>
  )
}

function BackTable({ y, x = 290, w = 320 }: { y: number; x?: number; w?: number }) {
  return (
    <g stroke={INK} strokeWidth="2.6" strokeLinejoin="round">
      <path d={`M${x + 16} ${y + 16}V${y + 130}H${x + 32}V${y + 16}M${x + w - 32} ${y + 16}V${y + 130}H${x + w - 16}V${y + 16}`} fill="#7d4e2b" />
      <rect x={x} y={y} width={w} height="20" rx="3" fill="#b9783f" />
    </g>
  )
}

const LibraryMe = memo(function LibraryMe() {
  return (
    <Layer>
      <LibraryWall />
      <Shelf x={352} y={210} w={84} h={270} rows={5} seed={3} book={8} wood="#a06a3c" />
      <Shelf x={464} y={210} w={84} h={270} rows={5} seed={4} book={8} wood="#a06a3c" />
      <rect y="480" width="900" height="420" fill="#c98f55" />
      <path d="M0 480H900" stroke={INK} strokeWidth="2.5" />
      <Shelf x={120} y={160} w={206} h={400} rows={5} seed={7} book={14} />
      <Shelf x={574} y={160} w={206} h={400} rows={5} seed={9} book={14} />
      <BackTable y={500} x={250} w={400} />
      <DeskLamp x={300} y={502} s={0.9} />
      <DeskLamp x={600} y={502} s={0.9} />
    </Layer>
  )
})

const LibraryAcross = memo(function LibraryAcross() {
  const w = [398, 152, 104, 268] as const
  return (
    <Layer>
      <LibraryWall hole={arch(...w)} />
      <ArchFrame x={w[0]} y={w[1]} w={w[2]} h={w[3]} />
      <rect y="470" width="900" height="430" fill="#c98f55" />
      <path d="M0 470H900" stroke={INK} strokeWidth="2.5" />
      <Shelf x={130} y={160} w={236} h={350} rows={5} seed={21} book={12} />
      <Shelf x={534} y={160} w={236} h={350} rows={5} seed={22} book={12} />
    </Layer>
  )
})

const LibraryRoom = memo(function LibraryRoom() {
  const windows = [260, 398, 536].map((x) => [x, 168, 104, 176] as const)
  return (
    <Layer>
      <path d={`M0 0H900V900H0Z${windows.map((w) => arch(...w)).join('')}`} fill="#ecd3a2" fillRule="evenodd" />
      {/* The vaulted ceiling. */}
      <path d="M0 0H900V260Q820 150 726 150Q590 60 450 128Q310 60 174 150Q80 150 0 260Z" fill="#a9713f" stroke={INK} strokeWidth="2.5" />
      <g fill="none" stroke="#7d4e2b" strokeWidth="13" strokeLinecap="round">
        <path d="M243 350V250Q243 150 312 134Q381 150 381 250V350M381 250Q381 150 450 134Q519 150 519 250V350M519 250Q519 150 588 134Q657 150 657 250V350" />
        <path d="M312 134Q300 60 240 0M450 134V0M588 134Q600 60 660 0" strokeWidth="9" />
      </g>
      {windows.map(([x, y, w, h]) => (
        <ArchFrame key={x} x={x} y={y} w={w} h={h} />
      ))}
      {/* The gallery with its railing, and shelves under it. */}
      <Shelf x={120} y={404} w={212} h={106} rows={2} seed={31} book={8} />
      <Shelf x={334} y={404} w={232} h={106} rows={2} seed={32} book={8} />
      <Shelf x={568} y={404} w={212} h={106} rows={2} seed={33} book={8} />
      <g stroke={INK} strokeWidth="2">
        <rect x="0" y="392" width="900" height="13" fill="#8a552d" />
        <path d={Array.from({ length: 46 }, (_, i) => `M${i * 20} 366V392`).join('')} stroke="#8a552d" strokeWidth="4" />
        <rect x="0" y="358" width="900" height="9" fill="#a06a3c" />
      </g>
      <rect y="510" width="900" height="390" fill="#c98f55" />
      <path d={`M0 510H900${[-3, -2, -1, 0, 1, 2, 3].map((i) => `M${450 + i * 90} 510L${450 + i * 210} 900`).join('')}`} stroke="#a56d3b" strokeWidth="2.5" />
      <HangingLamp x={312} y={236} s={0.62} />
      <HangingLamp x={588} y={236} s={0.62} />
      {/* Others, studying quietly. */}
      <BackTable y={524} x={150} w={170} />
      <DeskLamp x={286} y={526} s={0.5} />
      <Guest x={250} y={520} s={0.72} top="#b5667c" hair="#4a2c1c" bun />
      <BackTable y={524} x={580} w={170} />
      <DeskLamp x={614} y={526} s={0.5} />
      <Guest x={650} y={520} s={0.72} top="#4f7396" hair="#c39a5c" />
    </Layer>
  )
})

// ---------- The café ----------

const BRICKS = Array.from({ length: 26 }, (_, r) =>
  Array.from({ length: 19 }, (_, c) => `M${c * 50 + (r % 2) * 25} ${r * 20}v20`).join('') + `M0 ${r * 20}H900`,
).join('')

function CafeWall({ hole = '', brick = true }: { hole?: string; brick?: boolean }) {
  return (
    <>
      <path d={`M0 0H900V900H0Z${hole}`} fill={brick ? '#b8705a' : '#e6c9a4'} fillRule="evenodd" />
      {brick && (
        <>
          <clipPath id="study-bricks">
            <path d={`M0 0H900V900H0Z${hole}`} clipRule="evenodd" />
          </clipPath>
          <path d={BRICKS} stroke="#a5604c" strokeWidth="2" fill="none" clipPath="url(#study-bricks)" />
        </>
      )}
    </>
  )
}

const pane = (x: number, y: number, w: number, h: number) => `M${x} ${y}H${x + w}V${y + h}H${x}Z`

function PaneFrame({ x, y, w, h }: { x: number; y: number; w: number; h: number }) {
  return (
    <g fill="none">
      <rect x={x} y={y} width={w} height={h} stroke={INK} strokeWidth="13" />
      <rect x={x} y={y} width={w} height={h} stroke="#3f5a4c" strokeWidth="9" />
      <path d={`M${x + w / 2} ${y}V${y + h}M${x} ${y + h * 0.35}H${x + w}`} stroke="#3f5a4c" strokeWidth="5" />
      <rect x={x - 14} y={y + h + 4} width={w + 28} height="13" rx="3" fill="#8a552d" stroke={INK} strokeWidth="2.5" />
    </g>
  )
}

function Plant({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} stroke={INK} strokeWidth="2.2" strokeLinejoin="round">
      <g fill="#4f8a5b">
        <path d="M0 -28Q-40 -40 -36 -76Q-6 -64 0 -28Z" />
        <path d="M0 -28Q40 -42 38 -80Q6 -66 0 -28Z" />
        <path d="M0 -26Q-16 -66 4 -96Q20 -62 0 -26Z" fill="#66a56f" />
      </g>
      <path d="M-22 -30H22L16 0H-16Z" fill="#e8dcc6" />
    </g>
  )
}

function Fireplace({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} stroke={INK} strokeWidth="2.6" strokeLinejoin="round">
      <rect x="-92" y="-168" width="184" height="168" fill="#d8c4a4" />
      <path d="M-56 0V-86Q-56 -122 0 -122Q56 -122 56 -86V0Z" fill="#2c1820" />
      <rect x="-104" y="-184" width="208" height="20" rx="3" fill="#8a552d" />
      <g fill="#6b4226">
        <rect x="-40" y="-14" width="80" height="12" rx="6" />
        <rect x="-28" y="-25" width="58" height="12" rx="6" />
      </g>
    </g>
  )
}

function Counter({ x, y, w }: { x: number; y: number; w: number }) {
  return (
    <g stroke={INK} strokeWidth="2.6" strokeLinejoin="round">
      <rect x={x} y={y} width={w} height="150" fill="#3f5a4c" />
      {Array.from({ length: Math.floor(w / 62) }, (_, i) => (
        <rect key={i} x={x + 10 + i * 62} y={y + 26} width="50" height="104" fill="#4d6c5b" strokeWidth="1.8" />
      ))}
      <rect x={x - 8} y={y - 14} width={w + 16} height="16" rx="3" fill="#c58a50" />
    </g>
  )
}

function CoffeeMachine({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} stroke={INK} strokeWidth="2.4" strokeLinejoin="round">
      <rect x="-52" y="-84" width="104" height="32" rx="8" fill="#d9dbe2" />
      <rect x="-44" y="-52" width="88" height="42" fill="#8d92a0" />
      <rect x="-54" y="-12" width="108" height="12" rx="3" fill="#d9dbe2" />
      <path d="M-26 -52v12h12v-12M14 -52v12h12v-12" fill="#3b3646" />
      <path d="M-28 -12v-14h16v14zM12 -12v-14h16v14z" fill="#fff" />
      <circle cx="-32" cy="-68" r="6" fill="#e8574f" />
      <circle cx="0" cy="-68" r="8" fill="#fff" />
    </g>
  )
}

function MenuBoard({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x="-60" y="0" width="120" height="96" rx="4" fill="#2b2a33" stroke="#8a552d" strokeWidth="8" />
      <text x="0" y="28" textAnchor="middle" fill="#fff3d6" fontSize="19" fontWeight="700">
        Coffee
      </text>
      <path d="M-42 44H10M-42 58H2M-42 72H14M30 44H42M30 58H42M30 72H42" stroke="#d8cfe6" strokeWidth="4" strokeLinecap="round" />
    </g>
  )
}

function CupShelf({ x, y, w }: { x: number; y: number; w: number }) {
  return (
    <g stroke={INK} strokeWidth="2" strokeLinejoin="round">
      <rect x={x} y={y} width={w} height="9" fill="#8a552d" />
      {Array.from({ length: Math.floor(w / 30) }, (_, i) => (
        <path key={i} d={`M${x + 8 + i * 30} ${y - 18}h18l-3 18h-12z`} fill={['#fff', '#e9b7c6', '#a9d4c5'][i % 3]} />
      ))}
    </g>
  )
}

const CafeMe = memo(function CafeMe() {
  return (
    <Layer>
      <CafeWall />
      <rect y="0" width="900" height="24" fill="#6b4226" />
      <rect y="480" width="900" height="420" fill="#a8774c" />
      <path d="M0 480H900" stroke={INK} strokeWidth="2.5" />
      <Fireplace x={300} y={484} s={1.1} />
      <Plant x={236} y={282} s={0.55} />
      <Plant x={360} y={282} s={0.45} />
      <CupShelf x={520} y={250} w={160} />
      <CupShelf x={520} y={320} w={160} />
      <Shelf x={530} y={352} w={190} h={128} rows={2} seed={44} book={9} />
      <HangingLamp x={400} y={170} s={0.8} />
      <HangingLamp x={590} y={150} s={0.8} />
    </Layer>
  )
})

const CafeAcross = memo(function CafeAcross() {
  const w = [262, 170, 140, 210] as const
  return (
    <Layer>
      <CafeWall brick={false} hole={pane(...w)} />
      <rect y="0" width="900" height="24" fill="#6b4226" />
      <PaneFrame x={w[0]} y={w[1]} w={w[2]} h={w[3]} />
      <Plant x={250} y={470} s={0.9} />
      <MenuBoard x={604} y={160} s={0.95} />
      <CupShelf x={536} y={300} w={150} />
      <rect y="480" width="900" height="420" fill="#a8774c" />
      <path d="M0 480H900" stroke={INK} strokeWidth="2.5" />
      <CoffeeMachine x={606} y={392} s={0.85} />
      <Counter x={520} y={406} w={380} />
      <HangingLamp x={450} y={150} s={0.8} />
    </Layer>
  )
})

const CafeRoom = memo(function CafeRoom() {
  const windows: [number, number, number, number][] = [[250, 170, 120, 180], [120, 170, 100, 180]]
  return (
    <Layer>
      <CafeWall hole={windows.map((w) => pane(...w)).join('')} />
      <path d="M0 0H900V64H0Z" fill="#6b4226" />
      <path d="M0 64H900V76H0Z" fill="#8a552d" stroke={INK} strokeWidth="2" />
      {windows.map(([x, y, w, h]) => (
        <PaneFrame key={x} x={x} y={y} w={w} h={h} />
      ))}
      <rect y="500" width="900" height="400" fill="#a8774c" />
      <path d={`M0 500H900${[-3, -2, -1, 0, 1, 2, 3].map((i) => `M${450 + i * 90} 500L${450 + i * 210} 900`).join('')}`} stroke="#8c5f39" strokeWidth="2.5" />
      <Fireplace x={456} y={502} s={0.82} />
      <MenuBoard x={606} y={176} s={0.82} />
      <CupShelf x={556} y={300} w={150} />
      <CoffeeMachine x={612} y={394} s={0.7} />
      <Counter x={560} y={406} w={340} />
      <HangingLamp x={312} y={150} s={0.7} />
      <HangingLamp x={450} y={176} s={0.7} />
      <HangingLamp x={588} y={150} s={0.7} />
      <ChairBack x={286} y={497} s={0.5} />
      <Guest x={286} y={470} s={0.72} top="#d8a24a" hair="#2c1c18" bun />
      <BackTable y={496} x={236} w={110} />
      <Plant x={248} y={497} s={0.4} />
    </Layer>
  )
})

const ROOMS = {
  library: { me: LibraryMe, across: LibraryAcross, room: LibraryRoom },
  cafe: { me: CafeMe, across: CafeAcross, room: CafeRoom },
}

// ---------- The table in front ----------

function TableTop({ y, room, edge = 690 }: { y: number; room: StudyRoomName; edge?: number }) {
  return (
    <>
      <rect y={y} width="900" height={900 - y} fill={room === 'library' ? '#b9783f' : '#d39a62'} />
      <path
        d={`M0 ${y + 40}H300M380 ${y + 26}H640M560 ${y + 70}H900M60 ${y + 96}H330`}
        stroke={room === 'library' ? '#a56631' : '#bf8650'}
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path d={`M0 ${y}H900`} stroke={INK} strokeWidth="3" />
      <rect y={edge} width="900" height={900 - edge} fill={room === 'library' ? '#7d4e2b' : '#9a6238'} stroke={INK} strokeWidth="3" />
    </>
  )
}

/** In front of me: my arms, a notebook, and the back of my laptop. */
const MyDesk = memo(function MyDesk({ room, character }: { room: StudyRoomName; character: number }) {
  return (
    <Layer>
      <TableTop y={552} room={room} />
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
        <path d="M352 566Q352 556 362 556H538Q548 556 548 566L554 668H346Z" fill="#a8a3b8" />
        <path d="M334 668H566L560 680H340Z" fill="#c9c5d6" />
      </g>
      <g transform="translate(450 612) scale(1.25)">
        <KernelShape />
      </g>
      <Mug x={288} y={636} s={0.95} fill={room === 'library' ? '#f3ead8' : '#e9b7c6'} />
      <BookPile x={612} y={650} colors={['#355c6b', '#a4553b', '#5b4680']} />
      <g stroke={INK} strokeWidth="2.6" strokeLinejoin="round">
        <rect x="-30" y="-6" width="52" height="13" rx="4" fill="#ffe14a" transform="translate(296 660) rotate(-20)" />
        <rect x="16" y="-6" width="16" height="13" rx="4" fill="#5b5470" transform="translate(296 660) rotate(-20)" />
      </g>
    </Layer>
  )
})

/** Across from me: their arms and book when someone's there, and my laptop, open, with the timer. */
const TheirDesk = memo(function TheirDesk({ room, character }: { room: StudyRoomName; character: number | null }) {
  return (
    <Layer>
      <TableTop y={458} room={room} edge={860} />
      {character !== null && (
        <>
          <Arm character={character} d="M372 398Q338 432 366 454" />
          <Arm character={character} d="M528 398Q562 432 534 454" />
          <g stroke={INK} strokeWidth="3" strokeLinejoin="round">
            <path d="M388 392Q420 380 450 396Q480 380 512 392V462Q480 452 450 468Q420 452 388 462Z" fill="#fff8e8" />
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
        <path d="M262 508L334 494L346 536L272 552Z" fill="#fff8e8" />
        <path d="M280 516L328 507M283 527L331 518M286 538L320 531" stroke="#a99bc4" strokeWidth="2.6" strokeLinecap="round" />
      </g>
      <Mug x={606} y={546} s={0.92} fill={room === 'library' ? '#cfe3da' : '#f3ead8'} />
      <g stroke={INK} strokeWidth="3.6" strokeLinejoin="round">
        <rect x="318" y="488" width="264" height="162" rx="12" fill="#4a4460" />
        <rect x="330" y="500" width="240" height="140" rx="5" fill="#f4f0ff" />
        <path d="M312 650H588L612 742H288Z" fill="#c9c5d6" />
        <path d="M326 660H574L586 706H314Z" fill="#4a4460" strokeWidth="2.4" />
        <path d="M322 676H578M318 692H582M360 660L352 706M400 660L396 706M440 660L438 706M480 660V706M520 660L524 706" strokeWidth="1.8" stroke="#6e6787" />
      </g>
    </Layer>
  )
})

/** The big table in the middle of the room, in front of us. */
const RoomTable = memo(function RoomTable({ room }: { room: StudyRoomName }) {
  const library = room === 'library'
  return (
    <Layer>
      <g stroke={INK} strokeWidth="3" strokeLinejoin="round">
        <path d="M296 640V800H318V640M582 640V800H604V640" fill={library ? '#7d4e2b' : '#9a6238'} />
        <path d="M286 598H614L640 640H260Z" fill={library ? '#b9783f' : '#d39a62'} />
        <rect x="260" y="640" width="380" height="17" rx="3" fill={library ? '#8a552d' : '#a8703f'} />
        {/* My laptop, their book. */}
        <path d="M352 584H410L414 618H348Z" fill="#a8a3b8" />
        <path d="M494 606Q510 599 526 608Q542 599 558 606L564 624Q544 617 526 626Q508 617 488 624Z" fill="#fff8e8" />
      </g>
      <g transform="translate(381 601) scale(0.55)">
        <KernelShape />
      </g>
      {library ? <DeskLamp x={450} y={620} s={0.72} /> : <Plant x={450} y={620} s={0.42} />}
      <Mug x={318} y={624} s={0.42} />
      <Mug x={592} y={624} s={0.42} fill="#e9b7c6" />
    </Layer>
  )
})

// ---------- Light ----------

/** Where light falls in each view: x, y, how far. */
const LIGHTS: Record<StudyRoomName, Record<StudyView, [number, number, number][]>> = {
  library: {
    me: [[300, 470, 190], [600, 470, 190]],
    across: [[450, 560, 300], [300, 300, 200], [600, 300, 200]],
    room: [[312, 240, 150], [588, 240, 150], [450, 580, 220], [286, 500, 90], [614, 500, 90]],
  },
  cafe: {
    me: [[400, 180, 200], [590, 160, 200]],
    across: [[450, 160, 230], [600, 340, 200], [450, 560, 300]],
    room: [[312, 160, 160], [450, 186, 160], [588, 160, 160], [450, 580, 220]],
  },
}
const FIRES: Partial<Record<StudyView, [number, number, number]>> = { me: [300, 470, 1.1], room: [456, 490, 0.82] }

const Glow = memo(function Glow({ room, view, on, night }: { room: StudyRoomName; view: StudyView; on: boolean; night: boolean }) {
  return (
    <Layer className="scene-glow">
      <defs>
        <radialGradient id="study-glow">
          <stop offset="0" stopColor="#ffd98a" stopOpacity="0.5" />
          <stop offset="0.45" stopColor="#ffc86a" stopOpacity="0.16" />
          <stop offset="1" stopColor="#ffb84a" stopOpacity="0" />
        </radialGradient>
      </defs>
      {on && (
        <g opacity={night ? 1 : 0.45}>
          {LIGHTS[room][view].map(([x, y, r]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r={r} fill="url(#study-glow)" />
          ))}
        </g>
      )}
    </Layer>
  )
})

function Fire({ at: [x, y, s] }: { at: [number, number, number] }) {
  return (
    <Layer className="scene-fire">
      <g transform={`translate(${x} ${y}) scale(${s})`}>
        <circle cy="-40" r="120" fill="url(#study-glow)" />
        <path d="M-34 0Q-44 -34 -18 -54Q-20 -34 -6 -34Q-10 -68 12 -84Q10 -56 26 -46Q40 -30 32 0Z" fill="#ff8a3c" />
        <path d="M-18 0Q-24 -22 -8 -34Q-4 -20 4 -22Q4 -40 12 -48Q12 -30 20 -20Q24 -8 18 0Z" fill="#ffd54a" />
      </g>
    </Layer>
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
const Sitting = memo(function Sitting({ who, x, y, s, late = false }: { who: Person; x: number; y: number; s: number; late?: boolean }) {
  return (
    <Layer className={late ? 'scene-person late' : 'scene-person'}>
      <g transform={`translate(${x} ${y}) scale(${s})`}>
        <CharacterFigure character={who.character} accessory={who.accessory} />
      </g>
    </Layer>
  )
})

const STEAM: Record<StudyView, [number, number]> = { me: [288, 584], across: [606, 496], room: [318, 600] }

export function StudyScene({ room, view, night, rain, lamps, fire, me, buddy, clock, label }: SceneProps) {
  const Backdrop = ROOMS[room][view]
  const flames = room === 'cafe' && fire ? FIRES[view] : undefined
  // Windows only where you can see out.
  const outside = view === 'room' || view === 'across'

  return (
    <div className="scene" key={`${room}-${view}`}>
      {outside && <Sky night={night} />}
      {outside && rain && (
        <div className="scene-rain" aria-hidden="true">
          <i />
        </div>
      )}
      <Backdrop />
      {flames && <Fire at={flames} />}
      {view === 'me' && (
        <>
          <Sitting who={me} x={450} y={362} s={2.5} />
          <MyDesk room={room} character={me.character} />
        </>
      )}
      {view === 'across' && (
        <>
          <Layer>
            <ChairBack x={450} y={470} s={buddy ? 1.5 : 1.35} />
          </Layer>
          {buddy && <Sitting who={buddy} x={450} y={300} s={2.1} />}
          <TheirDesk room={room} character={buddy?.character ?? null} />
        </>
      )}
      {view === 'room' && (
        <>
          <Layer>
            <ChairBack x={378} y={628} s={0.84} />
            <ChairBack x={526} y={628} s={0.84} />
          </Layer>
          <Sitting who={me} x={378} y={536} s={0.98} />
          {buddy && <Sitting who={buddy} x={526} y={536} s={0.98} late />}
          <RoomTable room={room} />
        </>
      )}
      <Steam x={STEAM[view][0]} y={STEAM[view][1]} />
      {night && <div className="scene-night" />}
      <Glow room={room} view={view} on={lamps} night={night} />
      {view === 'across' && (
        <Layer>
          <text className="scene-clock" x="450" y="594" fontSize="66">
            {clock}
          </text>
          <text className="scene-clock-label" x="450" y="534" fontSize="19">
            {label}
          </text>
        </Layer>
      )}
    </div>
  )
}
