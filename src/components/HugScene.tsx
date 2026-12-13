import { HerBackHair } from './Characters'

/**
 * Two people walk toward each other and hug. She's shorter and rests her head on his chest; his arm goes
 * around her back, hers around his waist. Eyes close as they settle in, then they sway.
 * Pure SVG + CSS: the timeline lives in index.css under "Virtual hugs". Scales to its container, up to `size` wide.
 */
export function HugScene({ size = 240, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      className={`hug-scene ${className}`}
      style={{ maxWidth: size }}
      viewBox="0 -20 240 220"
      role="img"
      aria-label="Two people hugging"
    >
      <defs>
        {/* Everything except her body: her hair is drawn again over his arm, but never over her own top. */}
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
        {/* Teal (taller): West African, deep brown skin, short coily hair. Drawn first: she stands in front of him. */}
        <g className="hug-person hug-right">
          <rect className="hug-side-arm right" x="96" y="86" width="13" height="56" rx="6.5" transform="rotate(8 103 92)" />
          <rect className="hug-side-arm right" x="171" y="86" width="13" height="56" rx="6.5" transform="rotate(-8 177 92)" />
          <path className="hug-body right" d="M107 88 Q140 72 173 88 L178 182 Q140 190 102 182 Z" />
          <g className="hug-head right">
            <circle className="hug-face right" cx="140" cy="54" r="24" />
            <g className="hug-hair right">
              <path d="M117 50 Q116 28 140 27 Q164 28 163 50 Q152 38 140 38 Q128 38 117 50 Z" />
              <circle cx="114.4" cy="49.5" r="5.5" />
              <circle cx="116.2" cy="43.4" r="5.5" />
              <circle cx="119.5" cy="38" r="5.5" />
              <circle cx="124" cy="33.5" r="5.5" />
              <circle cx="129.4" cy="30.2" r="5.5" />
              <circle cx="135.5" cy="28.4" r="5.5" />
              <circle cx="141.8" cy="28.1" r="5.5" />
              <circle cx="148" cy="29.3" r="5.5" />
              <circle cx="153.8" cy="32" r="5.5" />
              <circle cx="158.7" cy="35.9" r="5.5" />
              <circle cx="162.5" cy="41" r="5.5" />
              <circle cx="165" cy="46.8" r="5.5" />
              <circle cx="120.3" cy="50.5" r="5" />
              <circle cx="122.3" cy="44.6" r="5" />
              <circle cx="126.1" cy="39.6" r="5" />
              <circle cx="131.2" cy="36" r="5" />
              <circle cx="137.2" cy="34.2" r="5" />
              <circle cx="143.5" cy="34.3" r="5" />
              <circle cx="149.4" cy="36.3" r="5" />
              <circle cx="154.4" cy="40.1" r="5" />
              <circle cx="158" cy="45.2" r="5" />
            </g>
            {/* Eyes open while walking in, then close into the hug. */}
            <g className="hug-eyes-open">
              <ellipse className="hug-pupil" cx="133" cy="55" rx="3" ry="3.6" />
              <ellipse className="hug-pupil" cx="147" cy="55" rx="3" ry="3.6" />
              <circle className="hug-glint" cx="134" cy="53.6" r="1.1" />
              <circle className="hug-glint" cx="148" cy="53.6" r="1.1" />
            </g>
            <g className="hug-eyes-closed">
              <path className="hug-eye" d="M129 54 q4 4 8 0" />
              <path className="hug-eye" d="M143 54 q4 4 8 0" />
            </g>
            <path className="hug-eye hug-smile" d="M135.5 63 q4.5 4.5 9 0" />
            <circle className="hug-blush" cx="127" cy="63" r="4" />
            <circle className="hug-blush" cx="153" cy="63" r="4" />
          </g>
        </g>
        {/* Purple (shorter): a full mass of soft black curls, open down her back. It tilts with her head. */}
        <g className="hug-person hug-left">
          <g className="hug-head left">
            <g transform="translate(100 98)">
              <HerBackHair />
            </g>
          </g>
        </g>
        <g className="hug-person hug-left">
          <rect className="hug-side-arm left" x="65" y="132" width="11" height="44" rx="5.5" transform="rotate(10 70.5 137)" />
          <rect className="hug-side-arm left" x="124" y="132" width="11" height="44" rx="5.5" transform="rotate(-10 129.5 137)" />
          <path className="hug-body left" d="M76 133 Q100 117 124 133 L134 182 Q100 190 66 182 Z" />
        </g>
        {/* His arms wrap around her: one around her back under her hair, passing behind her head. */}
        <g className="hug-person hug-right">
          <path className="hug-wrap-outline right" pathLength="100" d="M114 104 Q64 100 55 138" />
          <path className="hug-wrap right" pathLength="100" d="M114 104 Q64 100 55 138" />
          <circle className="hug-hand right" cx="54" cy="141" r="6.5" />
        </g>
        {/* Her hair falls over that arm. The mask keeps her top in front of her hair, as before. */}
        <g className="hug-person hug-left">
          <g mask="url(#hug-hair-over-arm)">
            <g className="hug-head left">
              <g transform="translate(100 98)">
                <HerBackHair />
              </g>
            </g>
          </g>
        </g>
        <g className="hug-person hug-left">
          <g className="hug-head left">
            <circle className="hug-face left" cx="100" cy="98" r="24" />
            <g className="hug-hair left">
              <path d="M76 93 Q75 70 100 70 Q125 70 124 93 Q113 81 100 82 Q87 81 76 93 Z" />
              <circle cx="88" cy="81" r="7" />
              <circle cx="100" cy="78" r="7.5" />
              <circle cx="112" cy="81" r="7" />
            </g>
            {/* Eyes open while walking in, then close into the hug. */}
            <g className="hug-eyes-open">
              <ellipse className="hug-pupil" cx="93" cy="99" rx="3" ry="3.6" />
              <ellipse className="hug-pupil" cx="107" cy="99" rx="3" ry="3.6" />
              <circle className="hug-glint" cx="94" cy="97.6" r="1.1" />
              <circle className="hug-glint" cx="108" cy="97.6" r="1.1" />
            </g>
            <g className="hug-eyes-closed">
              <path className="hug-eye" d="M89 98 q4 4 8 0" />
              <path className="hug-eye" d="M103 98 q4 4 8 0" />
            </g>
            <path className="hug-eye hug-smile" d="M95.5 107 q4.5 4.5 9 0" />
            <circle className="hug-blush" cx="87" cy="107" r="4" />
            <circle className="hug-blush" cx="113" cy="107" r="4" />
          </g>
          {/* Her arm wraps around his waist. */}
          <path className="hug-wrap-outline left" pathLength="100" d="M122 152 Q150 162 175 147" />
          <path className="hug-wrap left" pathLength="100" d="M122 152 Q150 162 175 147" />
          <circle className="hug-hand left" cx="177" cy="146" r="6.5" />
        </g>
        {/* His other arm comes from the top of his shoulder and wraps around her, over the top of her arm. */}
        <g className="hug-person hug-right">
          <path className="hug-wrap-outline right second" pathLength="100" d="M166 96 C171 140 122 152 62 158" />
          <path className="hug-wrap right second" pathLength="100" d="M166 96 C171 140 122 152 62 158" />
          <circle className="hug-hand right second" cx="59" cy="158" r="6.5" />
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
