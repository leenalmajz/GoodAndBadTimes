import christmas from '../assets/maps/christmas.webp'
import halloween from '../assets/maps/halloween.webp'
import ski from '../assets/maps/ski.webp'
import spring from '../assets/maps/spring.webp'

/** The character walks through a run of maps, 21 days (squares) each. Each map is a picture with a winding road. */
export const MAP_DAYS = 21

/** The size the spots are measured in. The pictures are 3:4. */
export const MAP_W = 380
export const MAP_H = (MAP_W * 4) / 3

type CornMapInfo = {
  theme: string
  name: string
  picture: string
  /** Where each spot sits on the picture's road: the start, days 1–20 and the finish, evenly spaced. */
  spots: [number, number][]
}

// prettier-ignore
export const MAPS: CornMapInfo[] = [
  {
    theme: 'christmas',
    name: 'The Christmas village',
    picture: christmas,
    spots: [
      [128, 462], [174, 421], [235, 397], [279, 355], [217, 341], [152, 339], [88, 323], [84, 274], [149, 273], [214, 279], [279, 269],
      [298, 219], [242, 184], [265, 142], [324, 116], [318, 58], [256, 59], [206, 101], [159, 146], [100, 173], [95, 128], [140, 81],
    ],
  },
  {
    theme: 'ski',
    name: 'The ski mountain',
    picture: ski,
    spots: [
      [216, 464], [147, 460], [171, 422], [235, 397], [278, 352], [211, 341], [141, 338], [77, 315], [101, 270], [170, 275], [239, 279],
      [301, 253], [273, 200], [237, 156], [301, 131], [333, 77], [275, 51], [218, 89], [169, 138], [109, 172], [91, 132], [140, 83],
    ],
  },
  {
    theme: 'halloween',
    name: 'The Halloween village',
    picture: halloween,
    spots: [
      [134, 485], [143, 436], [193, 413], [244, 392], [279, 355], [227, 341], [171, 340], [116, 334], [69, 306], [99, 270], [154, 273],
      [209, 279], [265, 275], [306, 241], [270, 207], [215, 198], [160, 191], [105, 179], [91, 143], [146, 140], [201, 148], [255, 139],
    ],
  },
  {
    theme: 'spring',
    name: 'The spring garden',
    picture: spring,
    spots: [
      [346, 425], [269, 453], [188, 464], [149, 433], [224, 401], [277, 352], [197, 341], [116, 334], [73, 282], [151, 273], [232, 279],
      [304, 247], [256, 192], [265, 142], [332, 102], [288, 49], [220, 86], [161, 144], [88, 171], [116, 109], [110, 55], [30, 67],
    ],
  },
]

/**
 * Which map a square is on, and how far along it. Square 0 is the start of map 0; square 21 is the end of
 * map 0 (they stay there, at the finish, until the next step takes them onto map 1).
 */
export function mapOf(square: number) {
  const index = square === 0 ? 0 : Math.floor((square - 1) / MAP_DAYS)
  return { index, day: square - index * MAP_DAYS, first: index * MAP_DAYS, ...MAPS[index % MAPS.length] }
}

/** A map's name in the middle of a sentence: "the Christmas village". */
export const inSentence = (name: string) => name.replace(/^The /, 'the ')

/** Whether this square finishes a map. */
export function finishesMap(square: number) {
  return square > 0 && square % MAP_DAYS === 0
}
