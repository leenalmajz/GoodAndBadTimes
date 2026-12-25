import { ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'

/** One line to tap in a list: a picture, a title with a line under it, and an arrow. */
export function Row({
  icon,
  tint,
  title,
  sub,
  onClick,
}: {
  icon: ReactNode
  /** The colour behind the icon; leave out for a picture that brings its own. */
  tint?: 'purple' | 'gold' | 'green' | 'rose' | 'night'
  title: string
  sub: ReactNode
  onClick: () => void
}) {
  return (
    <button type="button" className="row" onClick={onClick}>
      <span className={tint ? `row-icon tint-${tint}` : 'row-icon'} aria-hidden="true">
        {icon}
      </span>
      <span className="row-text">
        <strong>{title}</strong>
        <span className="row-sub">{sub}</span>
      </span>
      <ChevronRight className="row-go" size={20} aria-hidden="true" />
    </button>
  )
}
