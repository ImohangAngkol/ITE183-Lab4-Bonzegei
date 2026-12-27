// Chase camera behind and above your ship.
import { BOOST_THRESHOLD, CARRIER_FOV, isCarrier } from '../shared/constants.js'
import { flight, session } from '../state.js'
import { camera } from './stage.js'

// How far above the line of flight the camera looks. Higher puts your ship lower on screen.
const LOOK_RAISE = 40

const direction = (yaw, pitch) =>
  new THREE.Vector3(
    Math.cos(yaw) * Math.cos(pitch),
    Math.sin(pitch),
    Math.sin(yaw) * Math.cos(pitch),
  )

export function followShip(ship, pilot, dt) {
  const { wantYaw, wantPitch, predicted, shake } = flight
  const speed = predicted?.speed || 0
  const up = direction(wantYaw, wantPitch + Math.PI / 2)
  const look = direction(wantYaw, wantPitch)
  const back = direction(wantYaw, wantPitch).multiplyScalar(-260 - speed)
  const above = up.clone().multiplyScalar(105)

  camera.position.copy(ship.root.position).add(back).add(above)
  camera.up.copy(up)
  camera.lookAt(look.multiplyScalar(500).addScaledVector(up, LOOK_RAISE).add(ship.root.position))
  camera.position.x += (Math.random() - 0.5) * shake
  camera.position.y += (Math.random() - 0.5) * shake
  const wide = pilot.cooldown > BOOST_THRESHOLD ? 102 : 60 + speed * 0.55
  const fov = wide * (isCarrier(session.snapshot.flags, pilot) ? CARRIER_FOV : 1)
  camera.fov += (fov + flight.warp * 35 - camera.fov) * (1 - Math.exp(-dt / 140))
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
}
