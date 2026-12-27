// Arena layout. Obstacles collide as spheres; "kind" only changes how they look.
import {
  MAP_SCALE,
  BASES,
  WORLD_CEILING,
  WORLD_DEPTH,
  WORLD_WIDTH,
} from '../../public/js/shared/constants.js'

const OBSTACLE_COUNT = 91

// Seeded generator, so every match gets the same layout.
let seed = 7
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647

const isClear = (o) =>
  BASES.every((base) => Math.hypot(o.x - base.x, o.y - base.y) > 700 * MAP_SCALE) &&
  Math.hypot(o.x - WORLD_WIDTH / 2, o.y - WORLD_DEPTH / 2) > 850 * MAP_SCALE

function generateRocks() {
  const planet = {
    x: WORLD_WIDTH / 2,
    y: WORLD_DEPTH / 2,
    z: WORLD_CEILING / 2,
    r: 350 * MAP_SCALE,
    kind: 'planet',
  }
  const rocks = [planet]
  // Both halves mirror each other so neither team has an advantage.
  while (rocks.length < OBSTACLE_COUNT) {
    const kind = rocks.length % 10 === 1 ? 'crystal' : 'rock'
    const rock = {
      x: 700 * MAP_SCALE + random() * (WORLD_WIDTH / 2 - 900 * MAP_SCALE),
      y: 150 * MAP_SCALE + random() * (WORLD_DEPTH - 300 * MAP_SCALE),
      z: 120 * MAP_SCALE + random() * (WORLD_CEILING - 240 * MAP_SCALE),
      r: (kind === 'crystal' ? 170 : 70 + random() * 110) * MAP_SCALE,
      kind,
    }
    if (isClear(rock)) rocks.push(rock, { ...rock, x: WORLD_WIDTH - rock.x })
  }
  return rocks
}

export const rocks = generateRocks()
