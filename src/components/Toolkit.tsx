import type { Path } from './Home'

export type Tool = 'funny-videos' | 'share-video'

type Tile = { tool?: Tool; emoji: string; title: string; sub: string }

const TILES: Record<Path, { title: string; intro: string; tiles: Tile[] }> = {
  self: {
    title: 'Get support',
    intro: 'Pick whatever feels doable. Small things count.',
    tiles: [
      { tool: 'funny-videos', emoji: '😂', title: 'Funny videos', sub: 'Scroll through videos picked to make you laugh' },
      { emoji: '🌬️', title: 'Breathing', sub: 'Coming soon' },
      { emoji: '🪨', title: 'Grounding tasks', sub: 'Coming soon' },
      { emoji: '📓', title: 'Journal', sub: 'Coming soon' },
    ],
  },
  give: {
    title: 'Support someone',
    intro: 'A little care goes a long way on a hard day.',
    tiles: [
      { tool: 'share-video', emoji: '😂', title: 'Send a funny video', sub: 'Share a YouTube video that makes people laugh' },
      { emoji: '💌', title: 'Virtual postcard', sub: 'Coming soon' },
      { emoji: '🎨', title: 'Draw something', sub: 'Coming soon' },
      { emoji: '🎥', title: 'Video message', sub: 'Coming soon' },
    ],
  },
}

export function Toolkit({ path, onBack, onOpen }: { path: Path; onBack: () => void; onOpen: (tool: Tool) => void }) {
  const { title, intro, tiles } = TILES[path]
  return (
    <main className="screen checkin">
      <button type="button" className="link-button back" onClick={onBack}>
        ← Back
      </button>
      <section>
        <h1>{title}</h1>
        <p className="muted">{intro}</p>
      </section>
      <div className="tiles">
        {tiles.map((t) => (
          <button
            key={t.title}
            type="button"
            className="tile"
            disabled={!t.tool}
            onClick={() => t.tool && onOpen(t.tool)}
          >
            <span className="tile-emoji" aria-hidden="true">
              {t.emoji}
            </span>
            <strong>{t.title}</strong>
            <span className="tile-sub">{t.sub}</span>
          </button>
        ))}
      </div>
    </main>
  )
}
