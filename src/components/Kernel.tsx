/** A kernel's outline: a plump teardrop, pointed at the top (where it held the cob), round at the bottom. */
const OUTLINE =
  'M0 -13 C3 -13 6 -8 8.4 -2 C10.2 2.6 10.6 7 9 9.4 C7.4 11.6 3.6 12 0 12 C-3.6 12 -7.4 11.6 -9 9.4 C-10.6 7 -10.2 2.6 -8.4 -2 C-6 -8 -3 -13 0 -13 Z'

/**
 * A purple corn kernel: the game's currency. A plump teardrop with a yellow tip on top, the lighter germ on its
 * face and a shine, outlined in the characters' dark plum. Local units: centred on (0, 0), 21 × 25.
 */
export function KernelShape({ empty = false }: { empty?: boolean }) {
  return (
    <g className={empty ? 'kernel empty' : 'kernel'}>
      <path className="kernel-body" d={OUTLINE} />
      <path
        className="kernel-tip"
        d="M-7.4 -4.4 C-5.4 -9 -2.8 -13 0 -13 C2.8 -13 5.4 -9 7.4 -4.4 C3 -1.6 -3 -1.6 -7.4 -4.4 Z"
      />
      {!empty && (
        <>
          {/* The germ: the lighter teardrop on a kernel's face. */}
          <path className="kernel-germ" d="M0 0.6 C2.4 2.6 3 6 0 9 C-3 6 -2.4 2.6 0 0.6 Z" />
          <path className="kernel-shine" d="M-6.8 2.4 C-7.3 4.2 -7 6 -6.1 7.4" />
        </>
      )}
      <path className="kernel-outline" d={OUTLINE} />
    </g>
  )
}

/** The kernel as an icon in text: `size` is its width in px. Empty = not earned (a pale outline). */
export function Kernel({ size = 18, empty = false, label }: { size?: number; empty?: boolean; label?: string }) {
  return (
    <svg
      className="kernel-icon"
      width={size}
      height={(size * 28) / 22}
      viewBox="-11 -14 22 28"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <KernelShape empty={empty} />
    </svg>
  )
}

/** "12 🟣": a number of kernels with the icon. */
export function KernelCount({ count, size = 18 }: { count: number; size?: number }) {
  return (
    <span className="kernel-count">
      <Kernel size={size} />
      <span>{count}</span>
      <span className="sr-only">{count === 1 ? 'kernel' : 'kernels'}</span>
    </span>
  )
}
