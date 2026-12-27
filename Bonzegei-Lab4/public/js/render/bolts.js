// Laser bolts.
import { sounds } from '../audio.js'
import { BULLET_LIFE, TEAM_COLORS } from '../shared/constants.js'
import { session, sprites } from '../state.js'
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

function drawBolt(bullet, i) {
  const bolt = (pool[i] ??= createBolt())
  // Start each bolt at the ship as drawn, then blend into the server's real path.
  if (!offsets.has(bullet.n)) {
    offsets.set(bullet.n, launchOffset(bullet))
    if (offsets.size > 400) offsets.delete(offsets.keys().next().value)
  }
  const offset = offsets.get(bullet.n)
  const blend = bullet.life / BULLET_LIFE
  place(bolt, bullet.x + offset.x * blend, bullet.y + offset.y * blend, bullet.z + offset.z * blend)
  bolt.rotation.set(
    0,
    -Math.atan2(bullet.vy, bullet.vx),
    Math.atan2(bullet.vz, Math.hypot(bullet.vx, bullet.vy)),
  )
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
