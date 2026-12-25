import { useQuery } from 'convex/react'
import { api } from '../../convex/_generated/api'
import {
  Anchor,
  CassetteTape,
  Gift,
  HandHeart,
  Headphones,
  Laugh,
  Lock,
  type LucideIcon,
  Mail,
  Mic,
  Music,
  NotebookPen,
  Puzzle,
  Wind,
} from 'lucide-react'
import type { Path } from './Home'
import { IdeasBar, type IdeasScreen } from './Ideas'

export type Tool =
  | 'funny-videos'
  | 'share-video'
  | 'open-post'
  | 'write-postcard'
  | 'open-voices'
  | 'voice-message'
  | 'journal'
  | 'breathing'
  | 'grounding'
  | 'mini-games'
  | 'gifts'
  | 'send-gift'
  | 'send-hug'
  | 'send-song'
  | 'songs'

/** Tiles that help in the same way, under one heading. */
type Group = { name: string; tint: 'purple' | 'gold' | 'green' | 'rose'; tiles: Tile[] }
type Tile = { tool?: Tool; Icon: LucideIcon; title: string; sub: string; badge?: number; locked?: boolean }

export function Toolkit({
  path,
  onBack,
  onOpen,
  onIdeas,
}: {
  path: Path
  onBack: () => void
  onOpen: (tool: Tool) => void
  onIdeas: (screen: IdeasScreen) => void
}) {
  const inbox = useQuery(api.postcards.inbox, path === 'self' ? {} : 'skip')
  const videos = useQuery(api.videoMessages.inbox, path === 'self' ? {} : 'skip')
  const wrappedGifts = useQuery(api.gifts.unopenedCount, path === 'self' ? {} : 'skip') ?? 0

  let title: string
  let intro: string
  let groups: Group[]
  if (path === 'self') {
    const unopened = inbox?.cards.filter((c) => !c.opened).length ?? 0
    const hasCards = (inbox?.cards.length ?? 0) > 0
    const newYearCards = inbox?.cards.filter((c) => c.design) ?? []
    const postSub = !hasCards
      ? 'No postcards yet'
      : !inbox?.canOpen && newYearCards.length > 0
        ? newYearCards.some((c) => !c.opened)
          ? 'A New Year postcard is waiting for you 🎆'
          : 'See your New Year postcards again'
      : inbox?.canOpen
        ? unopened > 0
          ? 'Postcards from your buddies'
          : 'Read your postcards again'
        : inbox?.reason === 'FEELING_OKAY'
          ? 'Saved for harder moments 💜'
          : 'Opens after a check-in at “Not doing well” or lower'
    const unwatched = videos?.cards.filter((c) => !c.opened).length ?? 0
    const hasVideos = (videos?.cards.length ?? 0) > 0
    const videoSub = !hasVideos
      ? 'No voice messages yet'
      : videos?.canOpen
        ? unwatched > 0
          ? 'Tapes your buddies recorded for you'
          : 'Listen to them again'
        : videos?.reason === 'FEELING_OKAY'
          ? 'Saved for your hardest moments 💜'
          : 'Opens after a check-in at “Really struggling” or lower'
    title = 'Get support'
    intro = 'Pick whatever feels doable. Small things count.'
    groups = [
      {
        name: 'Calm down',
        tint: 'green',
        tiles: [
          { tool: 'breathing', Icon: Wind, title: 'Breathing', sub: 'Follow a calm rhythm to slow everything down' },
          { tool: 'grounding', Icon: Anchor, title: 'Grounding tasks', sub: 'For splitting, numbness, or when it’s all too much' },
        ],
      },
      {
        name: 'From your buddies',
        tint: 'purple',
        tiles: [
          {
            tool: 'open-post',
            Icon: Mail,
            title: 'Open post',
            sub: postSub,
            badge: inbox?.cards.filter((c) => !c.opened && c.canOpen).length,
            // New Year cards open any time; the others are locked one by one inside.
            locked: !hasCards || (!inbox?.canOpen && newYearCards.length === 0),
          },
          {
            tool: 'open-voices',
            Icon: CassetteTape,
            title: 'Voice messages',
            sub: videoSub,
            badge: videos?.canOpen ? unwatched : 0,
            locked: !hasVideos || !videos?.canOpen,
          },
          { tool: 'gifts', Icon: Gift, title: 'Gifts', sub: 'Vouchers your buddies sent you', badge: wrappedGifts },
          { tool: 'songs', Icon: Headphones, title: 'Songs', sub: 'Songs your buddies sent you, to play again' },
        ],
      },
      {
        name: 'Let it out, or take a break',
        tint: 'gold',
        tiles: [
          { tool: 'journal', Icon: NotebookPen, title: 'Journal', sub: 'Write or sketch what you feel. Only you can read it' },
          { tool: 'funny-videos', Icon: Laugh, title: 'Funny videos', sub: 'Scroll through videos picked to make you laugh' },
          { tool: 'mini-games', Icon: Puzzle, title: 'Mini games', sub: 'Sudoku and picture puzzles to quietly get lost in' },
        ],
      },
    ]
  } else {
    title = 'Support someone'
    intro = 'A little care goes a long way on a hard day.'
    groups = [
      {
        name: 'Right away',
        tint: 'rose',
        tiles: [
          { tool: 'send-hug', Icon: HandHeart, title: 'Virtual hug', sub: 'A hug they’ll feel the next time they open the app' },
          { tool: 'send-song', Icon: Music, title: 'Send a song', sub: 'Share a song from Spotify to listen to together' },
          { tool: 'send-gift', Icon: Gift, title: 'Send a gift', sub: 'A coffee, cake or treat voucher, wrapped up' },
        ],
      },
      {
        name: 'For a harder day',
        tint: 'purple',
        tiles: [
          { tool: 'write-postcard', Icon: Mail, title: 'Virtual postcard', sub: 'Draw or write something for your buddy' },
          { tool: 'voice-message', Icon: Mic, title: 'Voice message', sub: 'Record something only your buddy will hear' },
        ],
      },
      {
        name: 'For everyone',
        tint: 'gold',
        tiles: [
          { tool: 'share-video', Icon: Laugh, title: 'Send a funny video', sub: 'Share a YouTube video that makes people laugh' },
        ],
      },
    ]
  }

  return (
    <main className="screen checkin">
      <button type="button" className="link-button back" onClick={onBack}>
        ← Back
      </button>
      <section>
        <h1>{title}</h1>
        <p className="muted">{intro}</p>
      </section>
      {groups.map((group) => (
        <section key={group.name} className="tile-group">
          <h2 className="section-title">{group.name}</h2>
          <div className="tiles">
            {group.tiles.map((t) => (
              <button
                key={t.title}
                type="button"
                className="tile"
                disabled={!t.tool || t.locked}
                onClick={() => t.tool && onOpen(t.tool)}
              >
                {t.badge ? (
                  <span className="badge tile-badge" aria-label={`${t.badge} new`}>
                    {t.badge}
                  </span>
                ) : null}
                {t.locked && <Lock className="tile-lock" size={16} aria-hidden="true" />}
                <span className={`row-icon tint-${group.tint}`} aria-hidden="true">
                  <t.Icon size={24} />
                </span>
                <strong>{t.title}</strong>
                <span className="tile-sub">{t.sub}</span>
              </button>
            ))}
          </div>
        </section>
      ))}
      <IdeasBar onOpen={onIdeas} />
    </main>
  )
}
