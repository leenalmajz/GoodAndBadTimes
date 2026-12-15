/**
 * Accessories from the Corn Path (convex/boardSquares.ts), drawn over a character's head.
 * Same local units as Characters.tsx: head centred on (0, 0), radius 24, eyes at x = ±7, y = 1.
 * None reaches higher than y = -37, so they fit the round mood portrait. The scarf sits at the neck, over the top.
 */
export function Accessory({ id }: { id: string | null | undefined }) {
  switch (id) {
    case 'flower':
      return (
        <g className="acc acc-flower" transform="translate(15 -19)">
          {[0, 72, 144, 216, 288].map((a) => (
            <ellipse key={a} cx="0" cy="-5" rx="3.6" ry="5" transform={`rotate(${a})`} />
          ))}
          <circle className="acc-flower-middle" r="3" />
        </g>
      )
    case 'scarf':
      return (
        <g className="acc acc-scarf">
          <path d="M-21 20 Q0 31 21 20 L23 28 Q0 40 -23 28 Z" />
          <path d="M9 30 L17 30 L19 50 L10 50 Z" />
          <path className="acc-stripe" d="M10.5 42 L18.4 42" />
        </g>
      )
    case 'glasses':
      return (
        <g className="acc acc-glasses">
          <circle cx="-7.5" cy="1" r="6.2" />
          <circle cx="7.5" cy="1" r="6.2" />
          <path d="M-1.3 0 Q0 -1.6 1.3 0 M-13.7 0 L-23 -3 M13.7 0 L23 -3" />
        </g>
      )
    case 'headphones':
      return (
        <g className="acc acc-headphones">
          <path className="acc-band" d="M-25 -2 Q-27 -33 0 -33 Q27 -33 25 -2" />
          <rect x="-30" y="-8" width="9" height="16" rx="4" />
          <rect x="21" y="-8" width="9" height="16" rx="4" />
        </g>
      )
    case 'sun-hat':
      return (
        <g className="acc acc-hat">
          <path d="M-18 -21 Q-17 -36 0 -36 Q17 -36 18 -21 Z" />
          <path className="acc-hat-ribbon" d="M-18 -24 Q0 -27 18 -24 L18 -21 Q0 -24 -18 -21 Z" />
          <ellipse cx="0" cy="-20" rx="35" ry="6" />
        </g>
      )
    case 'corn-crown':
      return (
        <g className="acc acc-crown">
          <path d="M-17 -20 L-19 -34 L-10 -27 L-4 -37 L0 -29 L4 -37 L10 -27 L19 -34 L17 -20 Z" />
          {[-11, -4, 4, 11].map((x) => (
            <circle key={x} className="acc-kernel" cx={x} cy="-24" r="2" />
          ))}
        </g>
      )
    default:
      return null
  }
}
