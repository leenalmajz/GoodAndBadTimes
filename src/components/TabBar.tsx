import { HandHeart, Heart, House, Sprout, Users } from 'lucide-react'

export type Tab = 'home' | 'board' | 'self' | 'give' | 'buddies'

const TABS = [
  { tab: 'home', label: 'Home', Icon: House },
  { tab: 'board', label: 'Corn Path', Icon: Sprout },
  { tab: 'self', label: 'Support', Icon: Heart },
  { tab: 'give', label: 'Give', Icon: HandHeart },
  { tab: 'buddies', label: 'Buddies', Icon: Users },
] as const

/** The main places, always within reach of a thumb. */
export function TabBar({
  current,
  badges,
  onOpen,
}: {
  current: Tab
  badges: Partial<Record<Tab, { count: number; label: string }>>
  onOpen: (tab: Tab) => void
}) {
  return (
    <nav className="tab-bar" aria-label="Main">
      {TABS.map(({ tab, label, Icon }) => {
        const badge = badges[tab]
        return (
          <button
            key={tab}
            type="button"
            className="tab"
            aria-current={tab === current ? 'page' : undefined}
            onClick={() => onOpen(tab)}
          >
            <span className="tab-icon">
              <Icon size={23} strokeWidth={tab === current ? 2.4 : 1.9} aria-hidden="true" />
              {badge && badge.count > 0 && (
                <span className="badge tab-badge" aria-label={`${badge.count} ${badge.label}`}>
                  {badge.count}
                </span>
              )}
            </span>
            {label}
          </button>
        )
      })}
    </nav>
  )
}
