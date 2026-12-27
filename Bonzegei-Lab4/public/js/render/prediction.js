// Moves your own ship straight away, then the server accepts where it is.
import { forwardAxis, strafeAxis } from '../controls.js'
import {
  BOOST_THRESHOLD,
  CARRIER_SPEED,
  REVERSE_SPEED,
  isCarrier,
  DRAG_BLEND,
  ROCK_PADDING,
  THRUST_BLEND,
  TICK_MS,
  WALL_MARGIN,
  WORLD_CEILING,
  WORLD_DEPTH,
  WORLD_WIDTH,
} from '../shared/constants.js'
import { flight, session } from '../state.js'

// Units per tick as flown by the browser.
const CRUISE_SPEED = 45
const BOOST_SPEED = 64
const RESYNC_DISTANCE = 2500
const LIMITS = { x: WORLD_WIDTH, y: WORLD_DEPTH, z: WORLD_CEILING }

function collideWithObstacles(ship) {
  for (const rock of flight.obstacles) {
    if (rock.gone) continue
    const length = Math.hypot(ship.x - rock.x, ship.y - rock.y, ship.z - rock.z)
    const limit = rock.r + ROCK_PADDING
    if (length && length < limit) {
      for (const a of ['x', 'y', 'z']) ship[a] = rock[a] + ((ship[a] - rock[a]) / length) * limit
    }
  }
}

export function predict(server, dt) {
  const old = flight.predicted
  const lost =
    old && Math.hypot(server.x - old.x, server.y - old.y, server.z - old.z) > RESYNC_DISTANCE
  if (!old || lost) {
    flight.predicted = { x: server.x, y: server.y, z: server.z, vx: 0, vy: 0, vz: 0 }
  }
  const ship = flight.predicted
  const step = Math.min(dt, 50) / TICK_MS
  const forward = forwardAxis()
  const strafe = strafeAxis()
  const flat = Math.cos(flight.pitch)
  const cos = Math.cos(flight.yaw)
  const sin = Math.sin(flight.yaw)
  const drive = forward < 0 ? forward * REVERSE_SPEED : forward
  const want = {
    x: drive * cos * flat - strafe * sin,
    y: drive * sin * flat + strafe * cos,
    z: drive * Math.sin(flight.pitch),
  }
  // Measured before the reverse penalty, so that normalizing does not cancel it.
  const length = Math.hypot(forward, strafe)
  const boosting = server.cooldown > BOOST_THRESHOLD
  const penalty = isCarrier(session.snapshot.flags, server) ? CARRIER_SPEED : 1
  const speed = (boosting ? BOOST_SPEED : CRUISE_SPEED) * penalty
  const scale = length > 0.01 ? speed / length : 0
  const blend = 1 - Math.pow(1 - (scale ? THRUST_BLEND : DRAG_BLEND), step)
  for (const a of ['x', 'y', 'z']) {
    const velocity = 'v' + a
    ship[velocity] += (want[a] * scale - ship[velocity]) * blend
    const next = ship[a] + ship[velocity] * step
    ship[a] = Math.max(WALL_MARGIN, Math.min(LIMITS[a] - WALL_MARGIN, next))
  }
  collideWithObstacles(ship)
  ship.speed = Math.hypot(ship.vx, ship.vy, ship.vz)
  return { x: ship.x, y: ship.y, z: ship.z }
}
