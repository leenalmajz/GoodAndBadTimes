import { HerBackHair, HerBody, HerHead, HisBody, HisHead } from './Characters'

/**
 * The two characters, head and shoulders, slide in and hug: her head rests on his chest, he bows his head
 * toward hers, his arm comes over her shoulder and hers wraps around his side. Eyes close, they sway, hearts float.
 * Pure SVG + CSS: the timeline lives in index.css under "Virtual hugs". Scales to its container, up to `size` wide.
 */
export function HugScene({ size = 240, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      className={`hug-scene ${className}`}
      style={{ maxWidth: size }}
      viewBox="0 -8 240 206"
      role="img"
      aria-label="Two people hugging"
    >
      <g className="hug-sway">
        {/* Him (teal), behind on the left. */}
        <g className="hug-in left">
          <g transform="translate(88 70) scale(1.35)">
            <HisBody />
            <HisHead tilt={10} />
          </g>
        </g>

        {/* His arm goes around her back, behind her... */}
        <g className="hug-in left">
          <path className="hug-arm-outline right" pathLength="100" d="M140 132 C165 136 188 148 200 166" />
          <path className="hug-arm right" pathLength="100" d="M140 132 C165 136 188 148 200 166" />
        </g>

        {/* Her (purple), in front on the right, her head against his chest. */}
        <g className="hug-in right">
          <g transform="translate(148 112) scale(1.3)">
            <HerBackHair tilt={-10} />
            <HerBody />
            <HerHead tilt={-10} />
          </g>
          {/* Her arm around his waist. */}
          <path className="hug-arm-outline" pathLength="100" d="M112 192 C86 200 56 196 36 180" />
          <path className="hug-arm left" pathLength="100" d="M112 192 C86 200 56 196 36 180" />
          <circle className="hug-hand left" cx="34" cy="178" r="7" />
        </g>

        {/* ...and his hand rests on her far shoulder. */}
        <g className="hug-in left">
          <circle className="hug-hand right" cx="200" cy="166" r="7" />
        </g>
      </g>

      <g className="hug-hearts" aria-hidden="true">
        <path d="M196 28 c-6 -8 -18 -2 -12 8 l12 12 l12 -12 c6 -10 -6 -16 -12 -8 z" />
        <path d="M34 34 c-4 -5 -12 -1 -8 5 l8 8 l8 -8 c4 -6 -4 -10 -8 -5 z" />
        <path d="M222 74 c-4 -5 -12 -1 -8 5 l8 8 l8 -8 c4 -6 -4 -10 -8 -5 z" />
      </g>
    </svg>
  )
}
