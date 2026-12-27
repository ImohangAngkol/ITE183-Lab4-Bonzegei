// Laser bolts.
import { sounds } from '../audio.js'
import { BULLET_LIFE, BULLET_SPEED, SHOTS_FOLLOW_AIM, TEAM_COLORS } from '../shared/constants.js'
import { flight, session, sprites } from '../state.js'
import { glowSprite } from './meshes.js'
import { place, scene } from './stage.js'

const pool = []
const offsets = new Map() // bullet number -> gap between the drawn ship and the real path

function createBolt() {
  const group = new THREE.Group()
  const beam = new THREE.CylinderGeometry(1.6, 1.6, 34).rotateZ(-Math.PI / 2)
  for (const side of [-11, 11]) {
    const core = new THREE.Mesh(beam, new THREE.MeshBasicMaterial({ color: '#ffffff' }))
    core.position.z = side
    group.add(core)
  }
  group.halo = TEAM_COLORS.map((color) => glowSprite(color, 42))
  group.add(...group.halo)
  group.rotation.order = 'YZX'
  scene.add(group)
  return group
}

function launchOffset(bullet) {
  const ship = sprites.get(bullet.owner)
  if (!ship) return { x: 0, y: 0, z: 0 }
  const ticks = BULLET_LIFE - bullet.life
  return {
    x: ship.x - (bullet.x - bullet.vx * ticks),
    y: ship.y - (bullet.y - bullet.vy * ticks),
    z: ship.z - (bullet.z - bullet.vz * ticks),
  }
}

// Your own bolts are placed from the ship and aim as drawn this frame, so they stay exactly on the
// crosshair even between server updates.
function alongAim(bullet) {
  const ship = sprites.get(session.id)
  if (!SHOTS_FOLLOW_AIM || bullet.owner !== session.id || !flight.aiming || !ship) return null
  const travelled = (BULLET_LIFE - bullet.life) * BULLET_SPEED
  const flat = Math.cos(flight.pitch)
  const vx = Math.cos(flight.yaw) * flat
  const vy = Math.sin(flight.yaw) * flat
  const vz = Math.sin(flight.pitch)
  return {
    x: ship.x + vx * travelled,
    y: ship.y + vy * travelled,
    z: ship.z + vz * travelled,
    vx,
    vy,
    vz,
  }
}

// Start each bolt at the ship as drawn, then blend into the server's real path.
function alongServerPath(bullet) {
  if (!offsets.has(bullet.n)) {
    offsets.set(bullet.n, launchOffset(bullet))
    if (offsets.size > 400) offsets.delete(offsets.keys().next().value)
  }
  const offset = offsets.get(bullet.n)
  const blend = bullet.life / BULLET_LIFE
  const { vx, vy, vz } = bullet
  return {
    x: bullet.x + offset.x * blend,
    y: bullet.y + offset.y * blend,
    z: bullet.z + offset.z * blend,
    vx,
    vy,
    vz,
  }
}

function drawBolt(bullet, i) {
  const bolt = (pool[i] ??= createBolt())
  const { x, y, z, vx, vy, vz } = alongAim(bullet) ?? alongServerPath(bullet)
  place(bolt, x, y, z)
  bolt.rotation.set(0, -Math.atan2(vy, vx), Math.atan2(vz, Math.hypot(vx, vy)))
  bolt.halo.forEach((halo, team) => (halo.visible = team === bullet.team))
  bolt.visible = true

  const isNewShot = bullet.owner === session.id && bullet.life >= BULLET_LIFE - 4
  if (isNewShot && performance.now() - (bolt.heard || 0) > 150) {
    bolt.heard = performance.now()
    sounds.shot()
  }
}

export function drawBolts() {
  for (const bolt of pool) bolt.visible = false
  session.snapshot.bullets.forEach(drawBolt)
}
