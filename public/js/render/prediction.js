// Moves your own ship straight away, then the server accepts where it is.
import { forwardAxis, strafeAxis } from '../controls.js'
import { bump } from '../shared/collision.js'
import {
  BOOST_THRESHOLD,
  CARRIER_SPEED,
  REVERSE_SPEED,
  isCarrier,
  DRAG_BLEND,
  SHIP_RADIUS,
  THRUST_BLEND,
  TICK_MS,
  WALL_MARGIN,
  WORLD_CEILING,
  WORLD_DEPTH,
  WORLD_WIDTH,
} from '../shared/constants.js'
import { flight, session, sprites } from '../state.js'

// Units per tick as flown by the browser.
const CRUISE_SPEED = 45
const BOOST_SPEED = 64
const RESYNC_DISTANCE = 4000 // the server's copy of your ship trails behind on a slow link
const MAX_STEP = 20 // longest move between collision checks, so fast ships cannot skip through
const LIMITS = { x: WORLD_WIDTH, y: WORLD_DEPTH, z: WORLD_CEILING }

function collide(ship) {
  for (const { id, hp } of session.snapshot.players) {
    const other = id !== session.id && hp && sprites.get(id) // where that ship is drawn
    if (other) bump(ship, other, SHIP_RADIUS * 2)
  }
  for (const rock of flight.obstacles) {
    if (!rock.gone) bump(ship, rock, rock.r + SHIP_RADIUS)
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
  for (const a of ['x', 'y', 'z']) ship['v' + a] += (want[a] * scale - ship['v' + a]) * blend
  const parts = Math.max(1, Math.ceil((Math.hypot(ship.vx, ship.vy, ship.vz) * step) / MAX_STEP))
  for (let i = 0; i < parts; i++) {
    for (const a of ['x', 'y', 'z']) {
      const next = ship[a] + (ship['v' + a] * step) / parts
      ship[a] = Math.max(WALL_MARGIN, Math.min(LIMITS[a] - WALL_MARGIN, next))
    }
    collide(ship)
  }
  ship.speed = Math.hypot(ship.vx, ship.vy, ship.vz)
  return { x: ship.x, y: ship.y, z: ship.z }
}
