import { type Look, pair } from '../lib/characters'
import { BackHairArt, HeadArt } from './Characters'

/**
 * Two people walk toward each other and hug: the sender's character and the receiver's. The shorter one
 * (purple) rests their head on the taller one's (teal) chest; the taller one's arms go around their back,
 * theirs around the taller one's waist. Eyes close as they settle in, then they sway.
 * Pure SVG + CSS: the timeline lives in index.css under "Virtual hugs". Scales to its container, up to `size` wide.
 */
export function HugScene({
  size = 240,
  className = '',
  from,
  to,
}: {
  size?: number
  className?: string
  /** The sender's and the receiver's character numbers. */
  from?: number
  to?: number
}) {
  const { tall, short } = pair(from, to)
  if (!tall.tall) return <EvenHug size={size} className={className} right={tall} left={short} />
  return (
    <svg
      className={`hug-scene ${className}`}
      style={{ maxWidth: size }}
      viewBox="0 -20 240 220"
      role="img"
      aria-label="Two people hugging"
    >
      <defs>
        {/* Everything except the shorter one's body: their hair is drawn again over the arm, never over their own top. */}
        <mask id="hug-hair-over-arm" maskUnits="userSpaceOnUse" x="-40" y="-20" width="320" height="220">
          <rect x="-40" y="-20" width="320" height="220" fill="#fff" />
          <g fill="#000" stroke="#000" strokeWidth="2">
            <rect x="65" y="132" width="11" height="44" rx="5.5" transform="rotate(10 70.5 137)" />
            <rect x="124" y="132" width="11" height="44" rx="5.5" transform="rotate(-10 129.5 137)" />
            <path d="M76 133 Q100 117 124 133 L134 182 Q100 190 66 182 Z" />
          </g>
        </mask>
      </defs>
      <ellipse className="hug-shadow" cx="120" cy="188" rx="82" ry="8" />
      <g className="hug-sway">
        {/* Teal (taller). Drawn first: the shorter one stands in front. Long hair falls behind the shoulders. */}
        <g className="hug-person hug-right">
          <g className="hug-head right">
            <g transform="translate(140 54)">
              <BackHairArt look={tall} />
            </g>
          </g>
          <rect className="hug-side-arm right" x="96" y="86" width="13" height="56" rx="6.5" transform="rotate(8 103 92)" />
          <rect className="hug-side-arm right" x="171" y="86" width="13" height="56" rx="6.5" transform="rotate(-8 177 92)" />
          <path className="hug-body right" d="M107 88 Q140 72 173 88 L178 182 Q140 190 102 182 Z" />
          <g className="hug-head right">
            <g transform="translate(140 54)">
              <HeadArt look={tall} />
            </g>
          </g>
        </g>
        {/* Purple (shorter): the hair behind their back tilts with their head. */}
        <g className="hug-person hug-left">
          <g className="hug-head left">
            <g transform="translate(100 98)">
              <BackHairArt look={short} />
            </g>
          </g>
        </g>
        <g className="hug-person hug-left">
          <rect className="hug-side-arm left" x="65" y="132" width="11" height="44" rx="5.5" transform="rotate(10 70.5 137)" />
          <rect className="hug-side-arm left" x="124" y="132" width="11" height="44" rx="5.5" transform="rotate(-10 129.5 137)" />
          <path className="hug-body left" d="M76 133 Q100 117 124 133 L134 182 Q100 190 66 182 Z" />
        </g>
        {/* The taller one's arms wrap around: one around the back under the hair, passing behind the head. */}
        <g className="hug-person hug-right">
          <path className="hug-wrap-outline right" pathLength="100" d="M114 104 Q64 100 55 138" />
          <path className="hug-wrap right" pathLength="100" d="M114 104 Q64 100 55 138" />
          <circle className={`hug-hand right skin-${tall.skin}`} cx="54" cy="141" r="6.5" />
        </g>
        {/* Long hair falls over that arm. The mask keeps the top in front of the hair. */}
        <g className="hug-person hug-left">
          <g mask="url(#hug-hair-over-arm)">
            <g className="hug-head left">
              <g transform="translate(100 98)">
                <BackHairArt look={short} />
              </g>
            </g>
          </g>
        </g>
        <g className="hug-person hug-left">
          <g className="hug-head left">
            <g transform="translate(100 98)">
              <HeadArt look={short} />
            </g>
          </g>
          {/* The shorter one's arm wraps around the waist. */}
          <path className="hug-wrap-outline left" pathLength="100" d="M122 152 Q150 162 175 147" />
          <path className="hug-wrap left" pathLength="100" d="M122 152 Q150 162 175 147" />
          <circle className={`hug-hand left skin-${short.skin}`} cx="177" cy="146" r="6.5" />
        </g>
        {/* The other arm comes from the top of the shoulder and wraps around, over the top of their arm. */}
        <g className="hug-person hug-right">
          <path className="hug-wrap-outline right second" pathLength="100" d="M166 96 C171 140 122 152 62 158" />
          <path className="hug-wrap right second" pathLength="100" d="M166 96 C171 140 122 152 62 158" />
          <circle className={`hug-hand right second skin-${tall.skin}`} cx="59" cy="158" r="6.5" />
        </g>
      </g>
      <g className="hug-hearts" aria-hidden="true">
        <path d="M88 30 c-6 -8 -18 -2 -12 8 l12 12 l12 -12 c6 -10 -6 -16 -12 -8 z" />
        <path d="M62 50 c-4 -5 -12 -1 -8 5 l8 8 l8 -8 c4 -6 -4 -10 -8 -5 z" />
        <path d="M190 24 c-4 -5 -12 -1 -8 5 l8 8 l8 -8 c4 -6 -4 -10 -8 -5 z" />
      </g>
    </svg>
  )
}

/**
 * Two people the same height hug cheek to cheek. The sender, on the right (teal), puts an arm around the
 * other, from their far shoulder over the other's arm to the middle of their waist; the one on the left (purple) holds their waist.
 */
function EvenHug({ size, className, left, right }: { size: number; className: string; left: Look; right: Look }) {
  return (
    <svg
      className={`hug-scene even ${className}`}
      style={{ maxWidth: size }}
      viewBox="0 -20 240 220"
      role="img"
      aria-label="Two people hugging"
    >
      <ellipse className="hug-shadow" cx="120" cy="188" rx="82" ry="8" />
      <g className="hug-sway">
        {/* Hair behind the left one's back goes behind everyone, so it never covers the right one's face. */}
        <g className="hug-person hug-left">
          <g className="hug-head left">
            <g transform="translate(92 96)">
              <BackHairArt look={left} />
            </g>
          </g>
        </g>
        {/* Right (teal), drawn next: the left one stands a little in front. */}
        <g className="hug-person hug-right">
          <g className="hug-head right">
            <g transform="translate(148 96)">
              <BackHairArt look={right} />
            </g>
          </g>
          <rect className="hug-side-arm right" x="113" y="130" width="11" height="44" rx="5.5" transform="rotate(10 118.5 135)" />
          <rect
            className="hug-side-arm right"
            x="172"
            y="130"
            width="11"
            height="44"
            rx="5.5"
            transform="rotate(-10 177.5 135)"
          />
          <path className="hug-body right" d="M124 131 Q148 115 172 131 L182 180 Q148 188 114 180 Z" />
          <g className="hug-head right">
            <g transform="translate(148 96)">
              <HeadArt look={right} />
            </g>
          </g>
        </g>
        {/* Left (purple). */}
        <g className="hug-person hug-left">
          <rect className="hug-side-arm left" x="57" y="130" width="11" height="44" rx="5.5" transform="rotate(10 62.5 135)" />
          <rect className="hug-side-arm left" x="116" y="130" width="11" height="44" rx="5.5" transform="rotate(-10 121.5 135)" />
          <path className="hug-body left" d="M68 131 Q92 115 116 131 L126 180 Q92 188 58 180 Z" />
        </g>
        <g className="hug-person hug-left">
          <g className="hug-head left">
            <g transform="translate(92 96)">
              <HeadArt look={left} />
            </g>
          </g>
          {/* The left one's arm goes around the right one's waist. */}
          <path className="hug-wrap-outline left" pathLength="100" d="M110 154 Q140 168 170 158" />
          <path className="hug-wrap left" pathLength="100" d="M110 154 Q140 168 170 158" />
          <circle className={`hug-hand left skin-${left.skin}`} cx="172" cy="158" r="6.5" />
        </g>
        {/* The right one's arm comes from their far shoulder, over the left one's arm, to the middle of their waist. */}
        <g className="hug-person hug-right">
          <path className="hug-wrap-outline right" pathLength="100" d="M168 132 C174 164 130 168 94 162" />
          <path className="hug-wrap right" pathLength="100" d="M168 132 C174 164 130 168 94 162" />
          <circle className={`hug-hand right skin-${right.skin}`} cx="91" cy="162" r="6.5" />
        </g>
      </g>
      <g className="hug-hearts" aria-hidden="true">
        <path d="M120 40 c-6 -8 -18 -2 -12 8 l12 12 l12 -12 c6 -10 -6 -16 -12 -8 z" />
        <path d="M62 50 c-4 -5 -12 -1 -8 5 l8 8 l8 -8 c4 -6 -4 -10 -8 -5 z" />
        <path d="M184 44 c-4 -5 -12 -1 -8 5 l8 8 l8 -8 c4 -6 -4 -10 -8 -5 z" />
      </g>
    </svg>
  )
}
