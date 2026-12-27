// Pilot ships: your own aim, smoothing of other ships and their visual effects.
import { sounds } from '../audio.js'
import { strafeAxis } from '../controls.js'
import { wrapAngle } from '../math.js'
import { sampleShip } from '../net/interpolate.js'
import { BOOST_THRESHOLD, TEAM_COLORS } from '../shared/constants.js'
import { flight, session, sprites } from '../state.js'
import { updateCrosshair } from './aim.js'
import { applyArrival, arrivalLeft, startArrival } from './arrival.js'
import { followShip, shakeWreckView } from './camera.js'
import { destroyShip, drawDamage } from './damage.js'
import { updateKillcam } from './killcam.js'
import { glowSprite, makeShip } from './meshes.js'
import { predict } from './prediction.js'
import { place, scene } from './stage.js'

const ROLL_MS = 600
const ships = new Map() // pilot ID -> 3D model

export function clearShips() {
  for (const ship of ships.values()) scene.remove(ship.root)
  ships.clear()
}

function removeDeparted(players) {
  for (const [id, ship] of ships) {
    if (players.some((p) => p.id === id)) continue
    scene.remove(ship.root)
    ships.delete(id)
  }
}

// Forget aim and predicted position until the server places you again.
function releaseAim() {
  flight.aiming = false
  flight.predicted = null
}

// The ship chases the mouse aim with some weight, and banks into turns.
function steer(ship, pilot, dt) {
  // Take the server's heading after joining or respawning, then the mouse leads.
  if (!flight.aiming) {
    flight.yaw = flight.wantYaw = pilot.angle
    flight.pitch = flight.wantPitch = pilot.pitch
    flight.aiming = true
    return
  }
  const ease = 1 - Math.exp(-dt / 80)
  const limit = dt * 0.006
  const turn = wrapAngle(flight.wantYaw - flight.yaw) * ease
  const step = Math.max(-limit, Math.min(limit, turn))
  flight.yaw = wrapAngle(flight.yaw + step)
  flight.pitch = wrapAngle(flight.pitch + wrapAngle(flight.wantPitch - flight.pitch) * ease)
  const lean = Math.max(-1, Math.min(1, (step / dt) * 450 + strafeAxis() * 0.45))
  ship.bank = (ship.bank || 0) + (lean - (ship.bank || 0)) * ease
}

function rollAngle(ship, pilot, mine) {
  const now = performance.now()
  if (!mine && ship.rolls !== undefined && pilot.rolls > ship.rolls) {
    ship.roll = { start: now, dir: pilot.rollDir }
  }
  ship.rolls = pilot.rolls
  const roll = mine ? flight.roll : ship.roll
  const t = roll ? (now - roll.start) / ROLL_MS : 1
  return t < 1 ? roll.dir * Math.PI * 2 * t * t * (3 - 2 * t) : 0
}

function updateEffects(ship, pilot) {
  const boosting = pilot.cooldown > BOOST_THRESHOLD
  if (!ship.glow) {
    ship.add((ship.glow = glowSprite(TEAM_COLORS[pilot.team], 40)))
    ship.glow.position.x = -30
  }
  ship.glow.scale.setScalar((boosting ? 85 : 40) + Math.random() * 8)
  ship.flame.scale.x = boosting ? 2.5 : 1
  ship.flame.position.x = boosting ? -48 : -32
  ship.shield.visible = pilot.shield
  ship.pips.forEach((pip, i) => (pip.visible = i < pilot.hp))
}

function drawShip(pilot, sprite, dt) {
  if (!ships.has(pilot.id)) ships.set(pilot.id, makeShip(pilot.team))
  const ship = ships.get(pilot.id)
  const mine = pilot.id === session.id
  ship.root.visible = Boolean(pilot.hp)
  if (!pilot.hp && ship.hp) destroyShip(ship, TEAM_COLORS[pilot.team])
  ship.hp = pilot.hp
  // A new shield means the pilot has just spawned or respawned.
  if (pilot.hp && pilot.shield && !ship.shielded) {
    startArrival(ship, mine)
    if (mine) sounds.warp()
  }
  ship.shielded = pilot.shield
  if (!pilot.hp) {
    ship.lastAt = undefined
    if (mine) {
      releaseAim()
      shakeWreckView()
    }
    return
  }
  if (mine) steer(ship, pilot, dt)

  if (mine) Object.assign(sprite, predict(pilot, dt))
  else {
    const { x, y, z, angle } = sampleShip(pilot.id) ?? pilot
    Object.assign(sprite, { x, y, z, angle })
  }

  place(ship.root, sprite.x, sprite.y, sprite.z)
  ship.rotation.set(
    (mine ? ship.bank || 0 : 0) + rollAngle(ship, pilot, mine),
    -(mine ? flight.yaw : sprite.angle),
    mine ? flight.pitch : pilot.pitch,
  )
  updateEffects(ship, pilot)
  const left = arrivalLeft(ship)
  sprite.arriving = left > 0.02
  if (mine) {
    flight.warp = left
    followShip(ship, pilot, dt)
    updateCrosshair(pilot, sprite, dt)
  }
  // Last, so the camera stays put while the ship flies in past it.
  if (mine) applyArrival(ship, flight.yaw, flight.pitch)
  else applyArrival(ship, sprite.angle, pilot.pitch)
  drawDamage(ship, pilot.hp, dt, mine)
}

export function drawShips(dt) {
  const { players, countdown } = session.snapshot
  removeDeparted(players)
  flight.warp = 0
  if (countdown) releaseAim()
  for (const pilot of players) {
    const sprite = sprites.get(pilot.id)
    if (sprite) drawShip(pilot, sprite, dt)
  }
  updateKillcam(ships) // may take over the camera
}
