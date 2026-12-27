// Arena layout. Obstacles collide as spheres; "model" only picks the asteroid shape.
import {
  MAP_SCALE,
  BASES,
  WORLD_CEILING,
  WORLD_DEPTH,
  WORLD_WIDTH,
} from '../../public/js/shared/constants.js'

const OBSTACLE_COUNT = 91
const MODEL_COUNT = 6 // asteroid shapes in public/assets/asteroids.glb
const CANDIDATES = 40 // positions tried per asteroid; the roomiest one wins

// Seeded generator, so every match gets the same layout.
let seed = 7
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647

const isClear = (o) =>
  BASES.every((base) => Math.hypot(o.x - base.x, o.y - base.y) > 600 * MAP_SCALE + o.r)

// Free space between an asteroid and its nearest neighbor, including its own mirror image.
const gap = (o, rocks) =>
  Math.min(
    WORLD_WIDTH - 2 * o.x - 2 * o.r,
    ...rocks.map((other) => Math.hypot(o.x - other.x, o.y - other.y, o.z - other.z) - o.r - other.r),
  )

function candidate(r) {
  const edge = 100 * MAP_SCALE
  return {
    x: edge + random() * (WORLD_WIDTH / 2 - edge),
    y: edge + random() * (WORLD_DEPTH - 2 * edge),
    z: edge + random() * (WORLD_CEILING - 2 * edge),
    r,
  }
}

function generateRocks() {
  const center = {
    x: WORLD_WIDTH / 2,
    y: WORLD_DEPTH / 2,
    z: WORLD_CEILING / 2,
    r: 350 * MAP_SCALE,
    model: 3, // the roundest shape, so it matches its collision sphere closely
  }
  const rocks = [center]
  // Both halves mirror each other so neither team has an advantage.
  while (rocks.length < OBSTACLE_COUNT) {
    const r = (60 + random() * 120) * MAP_SCALE
    let best
    let room = -Infinity
    for (let i = 0; i < CANDIDATES; i++) {
      const rock = candidate(r)
      if (!isClear(rock)) continue
      const space = gap(rock, rocks)
      if (space > room) [best, room] = [rock, space]
    }
    if (!best) continue
    best.model = (rocks.length >> 1) % MODEL_COUNT
    rocks.push(best, { ...best, x: WORLD_WIDTH - best.x })
  }
  return rocks
}

export const rocks = generateRocks()
