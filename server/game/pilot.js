// A single pilot: spawning, control input and movement.
import {
  BASES,
  BOOST_COOLDOWN_MS,
  BOOST_THRESHOLD,
  CARRIER_SPEED,
  REVERSE_SPEED,
  DRAG_BLEND,
  SHIP_RADIUS,
  THRUST_BLEND,
  WALL_MARGIN,
  WORLD_CEILING,
  WORLD_DEPTH,
  WORLD_WIDTH,
} from '../../public/js/shared/constants.js'
import { bump } from '../../public/js/shared/collision.js'
import { rocks } from './arena.js'
import { clamp, distance } from './math.js'

const SPAWN_AHEAD = 160 // distance in front of the base; keeps the flag clear of the camera
const SPAWN_OFFSETS = [0, -200, 200, -400] // by team slot
const SPAWN_SHIELD_MS = 1500
const ROLL_COOLDOWN_MS = 1200
const INPUT_TIMEOUT_MS = 500
const CRUISE_SPEED = 15
const BOOST_SPEED = 24

export const freshStats = () => ({ points: 0, kills: 0, captures: 0, returns: 0, hits: 0 })

const idleControls = () => ({
  forward: 0,
  strafe: 0,
  pitch: 0,
  fire: false,
  pending: false,
  until: 0,
})

const clampToArena = (position) => ({
  x: clamp(position.x, WALL_MARGIN, WORLD_WIDTH - WALL_MARGIN),
  y: clamp(position.y, WALL_MARGIN, WORLD_DEPTH - WALL_MARGIN),
  z: clamp(position.z, WALL_MARGIN, WORLD_CEILING - WALL_MARGIN),
})

export function spawn(pilot, now) {
  Object.assign(pilot, idleControls(), {
    x: BASES[pilot.team].x + (pilot.team ? -SPAWN_AHEAD : SPAWN_AHEAD),
    y: WORLD_DEPTH / 2 + SPAWN_OFFSETS[pilot.slot],
    z: WORLD_CEILING / 2,
    vx: 0,
    vz: 0,
    clientAt: 0,
    vy: 0,
    angle: pilot.team ? Math.PI : 0,
    hp: 3,
    dead: 0,
    shield: now + SPAWN_SHIELD_MS,
    ready: 0,
    shot: 0,
  })
}

/** Applies one control message (URLSearchParams) from the pilot's browser. */
export function applyInput(pilot, query, now) {
  pilot.forward = clamp(query.get('forward'), -1, 1)
  pilot.strafe = clamp(query.get('strafe'), -1, 1)
  if (query.has('yaw')) pilot.angle = clamp(query.get('yaw'), -7, 7)
  if (query.has('pitch')) pilot.pitch = clamp(query.get('pitch'), -3.2, 3.2)

  const roll = Math.sign(Number(query.get('roll')) || 0)
  if (roll && now >= (pilot.rollReady || 0)) {
    pilot.rollReady = now + ROLL_COOLDOWN_MS
    pilot.rolls = (pilot.rolls || 0) + 1
    pilot.rollDir = roll
    pilot.vx -= Math.sin(pilot.angle) * roll * 60
    pilot.vy += Math.cos(pilot.angle) * roll * 60
  }

  if (query.has('x')) acceptClientPosition(pilot, query, now)

  pilot.fire = query.has('fire')
  if (pilot.fire && now >= pilot.shot) pilot.pending = true
  pilot.until = now + INPUT_TIMEOUT_MS
  if (query.has('boost') && now >= pilot.ready && (pilot.forward || pilot.strafe)) {
    pilot.ready = now + BOOST_COOLDOWN_MS
  }
}

// The pilot's own browser leads its movement. Jumps faster than a ship can fly are ignored.
function acceptClientPosition(pilot, query, now) {
  const target = clampToArena({ x: query.get('x'), y: query.get('y'), z: query.get('z') })
  const reach = 500 + 2500 * Math.min(1, (now - (pilot.clientAt || now)) / 1000)
  if (distance(pilot, target) <= reach) {
    Object.assign(pilot, target)
    pilot.clientAt = now
  }
}

/** Unit vector components for the pilot's current aim. */
export const heading = (pilot) => ({
  flat: Math.cos(pilot.pitch),
  up: Math.sin(pilot.pitch),
  cos: Math.cos(pilot.angle),
  sin: Math.sin(pilot.angle),
})

/** Advances one tick of movement, including arena and obstacle collisions. */
export function movePilot(pilot, now, carrying, broken) {
  applyThrust(pilot, now, carrying)
  Object.assign(pilot, clampToArena(pilot))
  collideWithRocks(pilot, broken)
}

function applyThrust(pilot, now, carrying) {
  // While the browser is supplying positions, the server does not move the ship itself.
  if (pilot.clientAt && now - pilot.clientAt < INPUT_TIMEOUT_MS) {
    pilot.vx = pilot.vy = pilot.vz = 0
    return
  }
  const active = now < pilot.until
  const { flat, up, cos, sin } = heading(pilot)
  const forward = active ? pilot.forward : 0
  const strafe = active ? pilot.strafe : 0
  const drive = forward < 0 ? forward * REVERSE_SPEED : forward
  const want = {
    x: drive * cos * flat - strafe * sin,
    y: drive * sin * flat + strafe * cos,
    z: drive * up,
  }
  // Measured before the reverse penalty, so that normalizing does not cancel it.
  const length = Math.hypot(forward, strafe)
  const boosting = pilot.ready - now > BOOST_THRESHOLD
  const speed = (boosting ? BOOST_SPEED : CRUISE_SPEED) * (carrying ? CARRIER_SPEED : 1)
  const scale = length > 0.01 ? speed / length : 0
  const blend = scale ? THRUST_BLEND : DRAG_BLEND
  for (const axis of ['x', 'y', 'z']) {
    const velocity = 'v' + axis
    pilot[velocity] += (want[axis] * scale - pilot[velocity]) * blend
    if (Math.abs(pilot[velocity]) < 0.02) pilot[velocity] = 0
    pilot[axis] += pilot[velocity]
  }
}

function collideWithRocks(pilot, broken) {
  for (const [index, rock] of rocks.entries()) {
    if (!broken?.has(index)) bump(pilot, rock, rock.r + SHIP_RADIUS)
  }
}

// A browser that is leading its own ship also handles its own collisions.
const selfLed = (pilot, now) => pilot.clientAt && now - pilot.clientAt < INPUT_TIMEOUT_MS

/** Keeps living ships from passing through each other. */
export function separatePilots(pilots, now) {
  const alive = pilots.filter((p) => !p.dead)
  for (const pilot of alive) {
    if (selfLed(pilot, now)) continue
    for (const other of alive) {
      if (other !== pilot) bump(pilot, other, SHIP_RADIUS * 2)
    }
  }
}
