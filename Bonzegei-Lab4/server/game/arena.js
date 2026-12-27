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
const SMALL_COUNT = 70 // destructible ones, on top of the large ones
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
  addDrift(rocks, 40, 80)
  const small = generateSmallRocks(rocks)
  addDrift(small, 30, 70)
  return [...rocks, ...small]
}

// Gives each mirrored pair the same slow loop, reflected, so both halves stay equal.
function addDrift(rocks, minReach, maxReach) {
  for (let i = rocks[0].small ? 0 : 1; i < rocks.length; i += 2) {
    const loop = {
      reach: (minReach + random() * (maxReach - minReach)) * MAP_SCALE,
      period: 9000 + random() * 9000, // ms per loop
      phase: random() * Math.PI * 2,
    }
    for (const [rock, mirror] of [[rocks[i], 1], [rocks[i + 1], -1]]) {
      rock.drift = { ...loop, mirror, x: rock.x, y: rock.y, z: rock.z }
    }
  }
}

// Small asteroids that players can shoot apart.
function generateSmallRocks(large) {
  const small = []
  while (small.length < SMALL_COUNT) {
    const rock = { ...candidate((28 + random() * 20) * MAP_SCALE), small: true }
    if (!isClear(rock) || gap(rock, [...large, ...small]) < 200) continue
    rock.model = (small.length >> 1) % MODEL_COUNT
    small.push(rock, { ...rock, x: WORLD_WIDTH - rock.x })
  }
  return small
}

export const rocks = generateRocks()
