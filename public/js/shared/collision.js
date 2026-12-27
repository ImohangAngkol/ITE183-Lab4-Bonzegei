// Solid bodies, shared so the browser and server agree.
const BOUNCE = 0.3 // share of the impact speed thrown back

/** Pushes the ship out to "limit" from a center and bounces it off. */
export function bump(ship, center, limit) {
  let x = ship.x - center.x
  let y = ship.y - center.y
  let z = ship.z - center.z
  const length = Math.hypot(x, y, z)
  if (length >= limit) return
  if (length) [x, y, z] = [x / length, y / length, z / length]
  else [x, y, z] = [1, 0, 0]
  ship.x = center.x + x * limit
  ship.y = center.y + y * limit
  ship.z = center.z + z * limit
  const inward = Math.min(0, ship.vx * x + ship.vy * y + ship.vz * z) * (1 + BOUNCE)
  ship.vx -= inward * x
  ship.vy -= inward * y
  ship.vz -= inward * z
}
