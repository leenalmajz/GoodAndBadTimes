// The gift voucher catalog, shared by the backend (validation, notifications) and the frontend (picker).

export const GIFT_CATEGORIES = [
  { id: 'coffee', emoji: '☕', title: 'Coffee', sub: 'A coffee or two at a lovely Vienna café' },
  { id: 'sacher', emoji: '🍰', title: 'Sacher Torte', sub: 'The original, at Café Sacher' },
  { id: 'pamper', emoji: '🧖', title: 'Pamper yourself', sub: 'Face masks, bath bombs, cosy things' },
  { id: 'cinema', emoji: '🎬', title: 'Cinema', sub: 'A film night out' },
  { id: 'wunsch', emoji: '🛍️', title: '150+ shops', sub: 'Nintendo, Zalando, Zara and many more' },
] as const
export type GiftCategoryId = (typeof GIFT_CATEGORIES)[number]['id']

export type GiftShop = {
  id: string
  category: GiftCategoryId
  name: string
  emoji: string
  /** Suggested amount in euros. */
  amount: number
  amountNote: string
  description: string
  buyUrl: string
  notes: string[]
  /** Accent colour for the voucher. */
  color: string
}

const WUNSCH_URL = 'https://shop.wunschgutschein.at/pages/digital-experience'
export const WUNSCH_ALL_SHOPS_URL = 'https://app.wunschgutschein.at/'

export const GIFT_SHOPS: GiftShop[] = [
  {
    id: 'coffee-pirates',
    category: 'coffee',
    name: 'Coffee Pirates',
    emoji: '☕',
    amount: 10,
    amountNote: '€10 · about 2 coffees',
    description: 'Specialty coffee roasted right in Vienna. Enough for two coffees, one now and one for later.',
    buyUrl: 'https://coffeepirates.at/products/gift-card-local-use',
    notes: ['Two coffees: one for today, one for a better day ☕', 'Go sit somewhere cosy and have a coffee on me'],
    color: '#8d5b3e',
  },
  {
    id: 'kaffemik',
    category: 'coffee',
    name: 'kaffemik',
    emoji: '☕',
    amount: 5,
    amountNote: '€5 · a coffee',
    description: 'A small, cosy specialty café. Five euros is a warm drink and a little break.',
    buyUrl: 'https://www.kaffemik.at/products/wertgutscheine-fur-das-cafe-kaffemik',
    notes: ['A warm coffee on me ☕', 'Take a little break, you deserve it'],
    color: '#8d5b3e',
  },
  {
    id: 'jonas-reindl',
    category: 'coffee',
    name: 'Jonas Reindl',
    emoji: '☕',
    amount: 10,
    amountNote: '€10 · about 2 coffees',
    description: 'Loved Vienna specialty coffee bar. Enough for two coffees.',
    buyUrl: 'https://www.jonasreindl.at/vouchers/voucher-10eur/',
    notes: ['Two coffees, maybe one with a friend? ☕', 'A coffee on me, whenever you need it'],
    color: '#8d5b3e',
  },
  {
    id: 'sacher',
    category: 'sacher',
    name: 'Café Sacher',
    emoji: '🍰',
    amount: 5,
    amountNote: 'Any amount · €5 suggested',
    description:
      'A value voucher for Café Sacher, home of the original Sachertorte. You choose the amount. €5 is a sweet start, more covers a coffee too.',
    buyUrl: 'https://voucher.sacher.com/en/gift-cards/value-voucher-5',
    notes: ['A slice of Sachertorte, because you deserve something sweet 🍰', 'Cake fixes a little bit of everything'],
    color: '#7b2d26',
  },
  {
    id: 'bipa',
    category: 'pamper',
    name: 'BIPA',
    emoji: '🧖',
    amount: 10,
    amountNote: 'From €10',
    description: 'A printable BIPA voucher for face masks, bath bombs, nice shower gel, fluffy socks… anything that feels like care.',
    buyUrl: 'https://www.bipa.at/p/bipa-gutschein-zum-ausdrucken/B3-254107',
    notes: [
      'Buy yourself a face mask and take 15 minutes just for you 🧖',
      'A bath bomb and a slow evening. Doctor’s orders 🛁',
    ],
    color: '#d9578a',
  },
  {
    id: 'haydn-kino',
    category: 'cinema',
    name: 'Haydn Kino',
    emoji: '🎬',
    amount: 10,
    amountNote: '€10',
    description: 'Vienna’s English-language cinema on Mariahilfer Straße. A couple of hours in another world.',
    buyUrl: 'https://www.haydnkino.at/Ticket/BuyVoucher',
    notes: ['Pick any film and escape for a while 🍿', 'Movie night on me 🎬'],
    color: '#3b4fa0',
  },
  {
    id: 'wunsch-nintendo',
    category: 'wunsch',
    name: 'Nintendo',
    emoji: '🎮',
    amount: 15,
    amountNote: '€15 · Wunschgutschein',
    description: 'A Wunschgutschein they swap for a Nintendo eShop card, or for any of 150+ other shops if they change their mind.',
    buyUrl: WUNSCH_URL,
    notes: ['Get yourself a cosy game 🎮', 'Something fun to get lost in'],
    color: '#e4000f',
  },
  {
    id: 'wunsch-zalando',
    category: 'wunsch',
    name: 'Zalando',
    emoji: '👗',
    amount: 15,
    amountNote: '€15 · Wunschgutschein',
    description: 'A Wunschgutschein they swap for Zalando, or for any of 150+ other shops.',
    buyUrl: WUNSCH_URL,
    notes: ['Something new and comfy to wear 👗', 'Treat yourself to something soft'],
    color: '#ff6900',
  },
  {
    id: 'wunsch-zara',
    category: 'wunsch',
    name: 'Zara',
    emoji: '👚',
    amount: 15,
    amountNote: '€15 · Wunschgutschein',
    description: 'A Wunschgutschein they swap for Zara, or for any of 150+ other shops.',
    buyUrl: WUNSCH_URL,
    notes: ['Something new that makes you feel good 👚', 'A little treat for you'],
    color: '#222222',
  },
  {
    id: 'wunsch-any',
    category: 'wunsch',
    name: 'Any shop',
    emoji: '🛍️',
    amount: 15,
    amountNote: '€15 · Wunschgutschein',
    description: 'A Wunschgutschein they can swap for any of 150+ shops. They choose what makes them happy.',
    buyUrl: WUNSCH_URL,
    notes: ['Pick whatever makes you smile 🛍️', 'You choose. Something just for you'],
    color: '#7c4dff',
  },
]

export const giftShop = (id: string) => GIFT_SHOPS.find((s) => s.id === id)
