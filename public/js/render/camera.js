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

let wreckView // where the camera stopped when your ship blew up

/** While you are down the camera holds still, apart from the shock of the blast. */
export function shakeWreckView() {
  wreckView ??= camera.position.clone()
  camera.position.copy(wreckView)
  camera.position.x += (Math.random() - 0.5) * flight.shake
  camera.position.y += (Math.random() - 0.5) * flight.shake
}

const WATCH_ANGLE = 0.65 // radians round from the nose: 0 is head-on, 1.57 is side-on
const WATCH_DISTANCE = 300
const WATCH_HEIGHT = 140 // higher looks down on the ship more steeply

/** Looks back at another ship from above and ahead, off to one side. */
export function watchShip(ship, yaw) {
  wreckView = undefined
  const at = ship.root.position
  camera.position.set(
    at.x + Math.cos(yaw + WATCH_ANGLE) * WATCH_DISTANCE,
    at.y + WATCH_HEIGHT,
    at.z + Math.sin(yaw + WATCH_ANGLE) * WATCH_DISTANCE,
  )
  camera.up.set(0, 1, 0)
  camera.lookAt(at)
  camera.fov = 60
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
}

export function followShip(ship, pilot, dt) {
  wreckView = undefined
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
