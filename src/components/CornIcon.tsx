import { useId } from 'react'

/** A purple corn cob with a smile. */
export function CornIcon({ size = 40 }: { size?: number }) {
  const id = useId()
  const kernels = `kernels-${id}`
  const clip = `cob-${id}`
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="corn-icon">
      <defs>
        <pattern id={kernels} width="6" height="6" patternUnits="userSpaceOnUse">
          <rect x="0.7" y="0.7" width="4.6" height="4.6" rx="1.8" fill="#c2a8ff" />
        </pattern>
        <clipPath id={clip}>
          <ellipse cx="32" cy="27" rx="13" ry="22" />
        </clipPath>
      </defs>
      {/* cob */}
      <ellipse cx="32" cy="27" rx="13" ry="22" fill="#8a55f6" />
      <rect x="18" y="4" width="28" height="46" fill={`url(#${kernels})`} clipPath={`url(#${clip})`} opacity="0.75" />
      <ellipse cx="32" cy="27" rx="13" ry="22" fill="none" stroke="#4a2a99" strokeWidth="2" />
      {/* husk leaves */}
      <path d="M32 60 C20 58 12 46 13 30 C19 38 25 44 32 50 Z" fill="#5cb85c" stroke="#2e7d32" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M32 60 C44 58 52 46 51 30 C45 38 39 44 32 50 Z" fill="#7ccf6a" stroke="#2e7d32" strokeWidth="1.6" strokeLinejoin="round" />
      {/* face */}
      <circle cx="27" cy="24" r="2.4" fill="#2a1f45" />
      <circle cx="37" cy="24" r="2.4" fill="#2a1f45" />
      <circle cx="23.5" cy="30" r="2" fill="#ff8fb8" opacity="0.8" />
      <circle cx="40.5" cy="30" r="2" fill="#ff8fb8" opacity="0.8" />
      <path d="M26.5 30.5 Q32 36.5 37.5 30.5" fill="none" stroke="#2a1f45" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  )
}
