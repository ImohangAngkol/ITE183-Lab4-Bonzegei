// Loads the asteroid shapes.
import { loadGlb } from './glb.js'

// Centers a shape and sizes it so that a scale of r matches a collision sphere of radius r.
function normalize(geometry) {
  geometry.center()
  const position = geometry.getAttribute('position')
  const vertex = new THREE.Vector3()
  let total = 0
  for (let i = 0; i < position.count; i++) total += vertex.fromBufferAttribute(position, i).length()
  const scale = (0.92 * position.count) / total
  geometry.scale(scale, scale, scale)
  geometry.computeBoundingSphere()
  return geometry
}

async function load() {
  const { geometries, map } = await loadGlb('assets/asteroids.glb')
  geometries.forEach(normalize)
  return { geometries, material: new THREE.MeshStandardMaterial({ map, roughness: 0.9 }) }
}

let loading
export const loadAsteroids = () => (loading ??= load())
