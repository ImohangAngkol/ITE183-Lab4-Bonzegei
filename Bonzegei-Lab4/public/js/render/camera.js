// Chase camera behind your ship, and the dot showing where its nose points.
import { $ } from '../dom.js'
import { BOOST_THRESHOLD } from '../shared/constants.js'
import { flight } from '../state.js'
import { camera } from './stage.js'

const direction = (yaw, pitch) =>
  new THREE.Vector3(
    Math.cos(yaw) * Math.cos(pitch),
    Math.sin(pitch),
    Math.sin(yaw) * Math.cos(pitch),
  )

const lead = $('#lead')

/** Positions an element over the point in the arena it belongs to. */
export function pinToScreen(element, projected) {
  element.style.left = (projected.x + 1) * 50 + '%'
  element.style.top = (1 - projected.y) * 50 + '%'
}

export function followShip(ship, pilot, dt) {
  const { wantYaw, wantPitch, predicted, shake } = flight
  const speed = predicted?.speed || 0
  const up = direction(wantYaw, wantPitch + Math.PI / 2)
  const look = direction(wantYaw, wantPitch)
  const back = direction(wantYaw, wantPitch).multiplyScalar(-260 - speed)
  const above = up.clone().multiplyScalar(105)

  camera.position.copy(ship.root.position).add(back).add(above)
  camera.up.copy(up)
  camera.lookAt(look.multiplyScalar(500).add(ship.root.position))
  camera.position.x += (Math.random() - 0.5) * shake
  camera.position.y += (Math.random() - 0.5) * shake
  const fov = pilot.cooldown > BOOST_THRESHOLD ? 102 : 60 + speed * 0.55
  camera.fov += (fov - camera.fov) * (1 - Math.exp(-dt / 140))
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()

  const nose = direction(flight.yaw, flight.pitch).multiplyScalar(500).add(ship.root.position)
  pinToScreen(lead, nose.project(camera))
}
