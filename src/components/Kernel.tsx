/**
 * A purple corn kernel: the game's currency. Wide and round at the top, tapering to a pale tip, with the
 * lighter germ on its face; outlined in the characters' dark plum. Local units: centred on (0, 0), 20 × 25.
 */
export function KernelShape({ empty = false }: { empty?: boolean }) {
  return (
    <g className={empty ? 'kernel empty' : 'kernel'}>
      {/* The pale tip where the kernel held onto the cob. */}
      <path className="kernel-tip" d="M-2.8 9 L2.8 9 Q2.3 12.6 0 12.6 Q-2.3 12.6 -2.8 9 Z" />
      <path
        className="kernel-body"
        d="M-9.5 -6 C-10 -12.8 10 -12.8 9.5 -6 C9.2 0.5 6.2 6 2.8 9.6 L-2.8 9.6 C-6.2 6 -9.2 0.5 -9.5 -6 Z"
      />
      {!empty && (
        <>
          {/* The germ: the lighter teardrop on a kernel's face. */}
          <path className="kernel-germ" d="M0.6 -3 C3.6 -3 4 2 0.6 6.4 C-2.8 2 -2.4 -3 0.6 -3 Z" />
          <path className="kernel-shine" d="M-5.6 -6.6 C-6 -3 -5.2 0.4 -3.8 3" />
          <ellipse className="kernel-glint" cx="4.4" cy="-7.6" rx="1.7" ry="1.3" />
        </>
      )}
    </g>
  )
}

/** The kernel as an icon in text: `size` is its width in px. Empty = not earned (a pale outline). */
export function Kernel({ size = 18, empty = false, label }: { size?: number; empty?: boolean; label?: string }) {
  return (
    <svg
      className="kernel-icon"
      width={size}
      height={(size * 26) / 22}
      viewBox="-11 -13 22 26"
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
