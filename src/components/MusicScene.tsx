/**
 * The two hug characters side by side, sharing a pair of earbuds and holding hands. The earbud cables
 * meet in a heart above their hands, heads bob to the beat and notes float up.
 * Pure SVG + CSS: the animation lives in index.css under "Send a song". Scales to its container, up to `size` wide.
 */
export function MusicScene({ size = 240, playing = true }: { size?: number; playing?: boolean }) {
  return (
    <svg
      className={`music-scene${playing ? ' playing' : ''}`}
      style={{ maxWidth: size }}
      viewBox="0 -20 240 220"
      role="img"
      aria-label="Two people sharing earbuds and listening to music"
    >
      <ellipse className="hug-shadow" cx="120" cy="188" rx="92" ry="8" />

      {/* Him (teal, taller) on the right. */}
      <g className="music-person right" transform="translate(8 0)">
        <rect className="hug-side-arm right" x="186" y="90" width="13" height="56" rx="6.5" transform="rotate(-10 192 96)" />
        <path className="hug-body right" d="M125 88 Q158 72 191 88 L196 182 Q158 190 120 182 Z" />
        <g className="music-head right">
          <circle className="hug-face right" cx="158" cy="54" r="24" />
          <g className="hug-hair right">
            <path d="M135 50 Q134 28 158 27 Q182 28 181 50 Q170 38 158 38 Q146 38 135 50 Z" />
            {[
              [132.4, 49.5],
              [134.2, 43.4],
              [137.5, 38],
              [142, 33.5],
              [147.4, 30.2],
              [153.5, 28.4],
              [159.8, 28.1],
              [166, 29.3],
              [171.8, 32],
              [176.7, 35.9],
              [180.5, 41],
              [183, 46.8],
            ].map(([cx, cy]) => (
              <circle key={`${cx}`} cx={cx} cy={cy} r="5.5" />
            ))}
            {[
              [138.3, 50.5],
              [140.3, 44.6],
              [144.1, 39.6],
              [149.2, 36],
              [155.2, 34.2],
              [161.5, 34.3],
              [167.4, 36.3],
              [172.4, 40.1],
              [176, 45.2],
            ].map(([cx, cy]) => (
              <circle key={`${cx}`} cx={cx} cy={cy} r="5" />
            ))}
          </g>
          <path className="hug-eye" d="M147 54 q4 4 8 0" />
          <path className="hug-eye" d="M161 54 q4 4 8 0" />
          <path className="hug-eye hug-smile" d="M153.5 63 q4.5 4.5 9 0" />
          <circle className="hug-blush" cx="145" cy="63" r="4" />
          <circle className="hug-blush" cx="171" cy="63" r="4" />
        </g>
      </g>

      {/* Her (purple, shorter) on the left. */}
      <g className="music-person left" transform="translate(-6 0)">
        <rect className="hug-side-arm left" x="40" y="136" width="11" height="44" rx="5.5" transform="rotate(12 45.5 141)" />
        <path className="hug-body left" d="M58 133 Q82 117 106 133 L116 182 Q82 190 48 182 Z" />
        <g className="music-head left">
          <g className="hug-hair left">
            <ellipse cx="82" cy="96" rx="28" ry="28" />
            <circle cx="82" cy="70" r="8" />
            <circle cx="66" cy="78" r="9" />
            <circle cx="76" cy="73" r="9.5" />
            <circle cx="88" cy="73" r="9.5" />
            <circle cx="98" cy="78" r="9" />
            <circle cx="57" cy="88" r="8.5" />
            <circle cx="55" cy="102" r="8.5" />
            <circle cx="57" cy="116" r="8" />
            <circle cx="107" cy="88" r="8.5" />
            <circle cx="109" cy="102" r="8.5" />
            <circle cx="107" cy="116" r="8" />
          </g>
          <circle className="hug-face left" cx="82" cy="98" r="24" />
          <g className="hug-hair left">
            <path d="M58 93 Q57 70 82 70 Q107 70 106 93 Q95 81 82 82 Q69 81 58 93 Z" />
            <circle cx="70" cy="81" r="7" />
            <circle cx="82" cy="78" r="7.5" />
            <circle cx="94" cy="81" r="7" />
          </g>
          <path className="hug-eye" d="M71 98 q4 4 8 0" />
          <path className="hug-eye" d="M85 98 q4 4 8 0" />
          <path className="hug-eye hug-smile" d="M77.5 107 q4.5 4.5 9 0" />
          <circle className="hug-blush" cx="69" cy="107" r="4" />
          <circle className="hug-blush" cx="95" cy="107" r="4" />
        </g>
      </g>

      {/* Holding hands, with the phone between them. */}
      <path className="hug-wrap-outline music-arm" d="M94 138 Q100 156 113 163" />
      <path className="hug-wrap left music-arm" d="M94 138 Q100 156 113 163" />
      <path className="hug-wrap-outline music-arm" d="M139 96 Q134 130 129 159" />
      <path className="hug-wrap right music-arm" d="M139 96 Q134 130 129 159" />
      <rect className="music-phone" x="113" y="148" width="16" height="25" rx="3.5" />
      <circle className="hug-hand left" cx="113" cy="164" r="6.5" />
      <circle className="hug-hand right" cx="129" cy="160" r="6.5" />

      {/* One earbud each: the cables meet in a heart, then run down to the phone. */}
      <g className="music-cable" aria-hidden="true">
        <path d="M101 106 C104 116 110 121 121 124" />
        <path d="M143 61 C147 92 140 112 121 124" />
        <path d="M121 142 L121 148" />
        <circle className="music-bud" cx="101" cy="102" r="4.2" />
        <circle className="music-bud" cx="142.5" cy="57" r="4.2" />
      </g>
      <path
        className="music-cable-heart"
        d="M121 124 c-6 -8 -17 -2 -11 7 l11 11 l11 -11 c6 -9 -5 -15 -11 -7 z"
        aria-hidden="true"
      />

      <g className="music-notes" aria-hidden="true">
        <text x="100" y="56">
          ♪
        </text>
        <text x="122" y="40">
          ♫
        </text>
        <text x="58" y="50">
          ♪
        </text>
        <text x="188" y="30">
          ♫
        </text>
        <text x="206" y="70">
          ♪
        </text>
      </g>
    </svg>
  )
}
