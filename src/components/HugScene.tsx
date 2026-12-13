/**
 * Two little people walk toward each other and hug: arms reach around each other's backs, heads lean in, they sway.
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
      <ellipse className="hug-shadow" cx="120" cy="188" rx="82" ry="8" />
      <g className="hug-sway">
        {/* Purple: soft black curls. Arms by their sides until they reach around each other. */}
        <g className="hug-person hug-left">
          <rect className="hug-side-arm left" x="53" y="106" width="13" height="50" rx="6.5" transform="rotate(8 60 112)" />
          <rect className="hug-side-arm left" x="128" y="106" width="13" height="50" rx="6.5" transform="rotate(-8 134 112)" />
          <path className="hug-body left" d="M65 108 Q97 92 129 108 L135 182 Q97 190 59 182 Z" />
          <g className="hug-head left">
            <g className="hug-hair left">
              <ellipse cx="94" cy="70" rx="28" ry="28" />
              <circle cx="94" cy="44" r="8" />
              <circle cx="78" cy="52" r="9" />
              <circle cx="88" cy="47" r="9.5" />
              <circle cx="100" cy="47" r="9.5" />
              <circle cx="110" cy="52" r="9" />
              <circle cx="69" cy="62" r="8.5" />
              <circle cx="67" cy="76" r="8.5" />
              <circle cx="69" cy="90" r="8" />
              <circle cx="119" cy="62" r="8.5" />
              <circle cx="121" cy="76" r="8.5" />
              <circle cx="119" cy="90" r="8" />
            </g>
            <circle className="hug-face left" cx="94" cy="72" r="24" />
            <g className="hug-hair left">
              <path d="M70 67 Q69 44 94 44 Q119 44 118 67 Q107 55 94 56 Q81 55 70 67 Z" />
              <circle cx="82" cy="55" r="7" />
              <circle cx="94" cy="52" r="7.5" />
              <circle cx="106" cy="55" r="7" />
            </g>
            {/* Eyes open while walking in, then close into the hug. */}
            <g className="hug-eyes-open">
              <ellipse className="hug-pupil" cx="87" cy="73" rx="3" ry="3.6" />
              <ellipse className="hug-pupil" cx="101" cy="73" rx="3" ry="3.6" />
              <circle className="hug-glint" cx="88" cy="71.6" r="1.1" />
              <circle className="hug-glint" cx="102" cy="71.6" r="1.1" />
            </g>
            <g className="hug-eyes-closed">
              <path className="hug-eye" d="M83 72 q4 4 8 0" />
              <path className="hug-eye" d="M97 72 q4 4 8 0" />
            </g>
            <path className="hug-eye hug-smile" d="M89.5 81 q4.5 4.5 9 0" />
            <circle className="hug-blush" cx="81" cy="81" r="4" />
            <circle className="hug-blush" cx="107" cy="81" r="4" />
          </g>
        </g>
        {/* Teal: West African, deep brown skin, short coily hair. */}
        <g className="hug-person hug-right">
          <rect className="hug-side-arm right" x="99" y="106" width="13" height="50" rx="6.5" transform="rotate(8 106 112)" />
          <rect className="hug-side-arm right" x="174" y="106" width="13" height="50" rx="6.5" transform="rotate(-8 180 112)" />
          <path className="hug-body right" d="M111 108 Q143 92 175 108 L181 182 Q143 190 105 182 Z" />
          <g className="hug-head right">
            <circle className="hug-face right" cx="146" cy="72" r="24" />
            <g className="hug-hair right">
              <path d="M123 68 Q122 46 146 45 Q170 46 169 68 Q158 56 146 56 Q134 56 123 68 Z" />
              <circle cx="120.4" cy="67.5" r="5.5" />
              <circle cx="122.2" cy="61.4" r="5.5" />
              <circle cx="125.5" cy="56" r="5.5" />
              <circle cx="130" cy="51.5" r="5.5" />
              <circle cx="135.4" cy="48.2" r="5.5" />
              <circle cx="141.5" cy="46.4" r="5.5" />
              <circle cx="147.8" cy="46.1" r="5.5" />
              <circle cx="154" cy="47.3" r="5.5" />
              <circle cx="159.8" cy="50" r="5.5" />
              <circle cx="164.7" cy="53.9" r="5.5" />
              <circle cx="168.5" cy="59" r="5.5" />
              <circle cx="171" cy="64.8" r="5.5" />
              <circle cx="126.3" cy="68.5" r="5" />
              <circle cx="128.3" cy="62.6" r="5" />
              <circle cx="132.1" cy="57.6" r="5" />
              <circle cx="137.2" cy="54" r="5" />
              <circle cx="143.2" cy="52.2" r="5" />
              <circle cx="149.5" cy="52.3" r="5" />
              <circle cx="155.4" cy="54.3" r="5" />
              <circle cx="160.4" cy="58.1" r="5" />
              <circle cx="164" cy="63.2" r="5" />
            </g>
            {/* Eyes open while walking in, then close into the hug. */}
            <g className="hug-eyes-open">
              <ellipse className="hug-pupil" cx="139" cy="73" rx="3" ry="3.6" />
              <ellipse className="hug-pupil" cx="153" cy="73" rx="3" ry="3.6" />
              <circle className="hug-glint" cx="140" cy="71.6" r="1.1" />
              <circle className="hug-glint" cx="154" cy="71.6" r="1.1" />
            </g>
            <g className="hug-eyes-closed">
              <path className="hug-eye" d="M135 72 q4 4 8 0" />
              <path className="hug-eye" d="M149 72 q4 4 8 0" />
            </g>
            <path className="hug-eye hug-smile" d="M141.5 81 q4.5 4.5 9 0" />
            <circle className="hug-blush" cx="133" cy="81" r="4" />
            <circle className="hug-blush" cx="159" cy="81" r="4" />
          </g>
          {/* Teal's arm comes from their shoulder and wraps around purple's lower back. */}
          <path className="hug-wrap-outline right" pathLength="100" d="M115 118 Q104 152 76 150" />
          <path className="hug-wrap right" pathLength="100" d="M115 118 Q104 152 76 150" />
          <circle className="hug-hand right" cx="74" cy="149" r="6.5" />
        </g>
        {/* Purple's arm wraps around teal's upper back, drawn last so it sits in front. */}
        <g className="hug-person hug-left">
          <path className="hug-wrap-outline left" pathLength="100" d="M107 122 Q138 110 168 126" />
          <path className="hug-wrap left" pathLength="100" d="M107 122 Q138 110 168 126" />
          <circle className="hug-hand left" cx="170" cy="127" r="6.5" />
        </g>
      </g>
      <g className="hug-hearts" aria-hidden="true">
        <path d="M120 8 c-6 -8 -18 -2 -12 8 l12 12 l12 -12 c6 -10 -6 -16 -12 -8 z" />
        <path d="M84 20 c-4 -5 -12 -1 -8 5 l8 8 l8 -8 c4 -6 -4 -10 -8 -5 z" />
        <path d="M156 20 c-4 -5 -12 -1 -8 5 l8 8 l8 -8 c4 -6 -4 -10 -8 -5 z" />
      </g>
    </svg>
  )
}
