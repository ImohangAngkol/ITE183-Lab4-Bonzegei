// The aiming display: a cross on the spot your shots will actually reach, and a fixed square that
// turns green while they would hit an enemy.
//
// The camera sits above the ship, so a fixed screen position only matches the line of fire at
// one distance. Instead, find what is in front of the guns and mark that point with the cross.
import { $ } from '../dom.js'
import {
  BULLET_RANGE,
  ROCK_HIT_PADDING,
  SHIP_HIT_RADIUS,
  WORLD_CEILING,
  WORLD_DEPTH,
  WORLD_WIDTH,
} from '../shared/constants.js'
import { flight, session, sprites } from '../state.js'
import { camera, place } from './stage.js'

const MIN_DISTANCE = 150
const SMOOTHING_MS = 60

const box = $('#aim-box')
const aimCross = $('#aim-cross')
const point = new THREE.Object3D()
let nearness = 1 / BULLET_RANGE // smoothed as 1/distance, so far changes move it very little

/** Positions an element over the point in the arena it belongs to. */
export function pinToScreen(element, projected) {
  element.style.left = (projected.x + 1) * 50 + '%'
  element.style.top = (1 - projected.y) * 50 + '%'
}

// Distance along the ray to a sphere, or Infinity if it misses.
function distanceToSphere(origin, ray, center, radius) {
  const dx = center.x - origin.x
  const dy = center.y - origin.y
  const dz = center.z - origin.z
  const along = dx * ray.x + dy * ray.y + dz * ray.z
  const missSquared = dx * dx + dy * dy + dz * dz - along * along
  if (along <= 0 || missSquared > radius * radius) return Infinity
  return along - Math.sqrt(radius * radius - missSquared)
}

function distanceToWall(origin, ray) {
  const limits = { x: WORLD_WIDTH, y: WORLD_DEPTH, z: WORLD_CEILING }
  return Math.min(
    ...['x', 'y', 'z'].map((axis) => {
      if (!ray[axis]) return Infinity
      return ((ray[axis] > 0 ? limits[axis] : 0) - origin[axis]) / ray[axis]
    }),
  )
}

// How far a shot would travel before hitting an enemy, an obstacle or a wall.
function traceShot(origin, ray, team) {
  let nearest = Math.min(BULLET_RANGE, distanceToWall(origin, ray))
  for (const rock of flight.obstacles) {
    if (rock.gone) continue
    const hit = distanceToSphere(origin, ray, rock, rock.r + ROCK_HIT_PADDING)
    nearest = Math.min(nearest, hit)
  }
  let onEnemy = false
  for (const enemy of session.snapshot.players) {
    const sprite = sprites.get(enemy.id)
    if (!sprite || enemy.team === team || !enemy.hp || enemy.shield) continue
    const hit = distanceToSphere(origin, ray, sprite, SHIP_HIT_RADIUS)
    if (hit < nearest) {
      nearest = hit
      onEnemy = true
    }
  }
  return { distance: Math.max(MIN_DISTANCE, nearest), onEnemy }
}

/** pilot is your own ship's server data, origin its position as drawn. */
export function updateCrosshair(pilot, origin, dt) {
  const flat = Math.cos(flight.pitch)
  const ray = {
    x: Math.cos(flight.yaw) * flat,
    y: Math.sin(flight.yaw) * flat,
    z: Math.sin(flight.pitch),
  }
  const shot = traceShot(origin, ray, pilot.team)
  box.classList.toggle('on-target', shot.onEnemy)
  const target = 1 / shot.distance
  nearness += (target - nearness) * (1 - Math.exp(-dt / SMOOTHING_MS))
  const distance = 1 / nearness
  place(
    point,
    origin.x + ray.x * distance,
    origin.y + ray.y * distance,
    origin.z + ray.z * distance,
  )
  const projected = point.position.project(camera)
  pinToScreen(aimCross, projected)
}
