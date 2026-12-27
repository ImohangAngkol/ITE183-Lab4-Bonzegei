// Warp-in on spawn: the ship shoots in from behind, then brakes to a stop at its spawn point.
const DURATION_MS = 1600
const DISTANCE = 1400 // how far behind it starts
const LAG_MS = 120 // others are drawn slightly in the past, so wait for their new position
const calm = window.matchMedia('(prefers-reduced-motion: reduce)')

export function startArrival(ship, mine) {
  if (calm.matches) return
  ship.arrival = performance.now() + (mine ? 0 : LAG_MS)
  if (ship.trail) return
  // A tapering streak of light behind the hull.
  ship.trail = new THREE.Mesh(
    new THREE.ConeGeometry(7, 150, 10, 1, true).rotateZ(Math.PI / 2).translate(-100, 0, 0),
    new THREE.MeshBasicMaterial({
      color: '#bfe4ff',
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  )
  ship.add(ship.trail)
}

/** 1 as the warp begins, easing to 0 once the ship has stopped. */
export function arrivalLeft(ship) {
  if (ship.arrival === undefined) return 0
  const t = Math.max(0, (performance.now() - ship.arrival) / DURATION_MS)
  return Math.pow(Math.max(0, 1 - t), 3)
}

/** Call every frame after the ship has been placed where it belongs. */
export function applyArrival(ship, yaw, pitch) {
  const left = arrivalLeft(ship)
  const back = -DISTANCE * left
  ship.root.position.x += Math.cos(yaw) * Math.cos(pitch) * back
  ship.root.position.y += Math.sin(pitch) * back
  ship.root.position.z += Math.sin(yaw) * Math.cos(pitch) * back
  ship.scale.x = 1 + 3 * left // stretched by speed
  if (ship.trail) {
    ship.trail.visible = left > 0
    ship.trail.material.opacity = Math.min(1, left * 3)
  }
  if (ship.arrival === undefined) return
  if (performance.now() < ship.arrival) ship.root.visible = false
  if (left > 0) ship.shield.visible = false
  else ship.arrival = undefined
}
