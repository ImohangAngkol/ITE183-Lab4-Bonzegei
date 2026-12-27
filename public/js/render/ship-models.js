// The hull model flown by each team.
import { loadGlb } from './glb.js'

const PATHS = ['assets/cyan-ship.glb', 'assets/rose-ship.glb'] // indexed by team
const LENGTH = 52 // nose to tail, before the ship is scaled up in the arena

async function load(path) {
  const { json, geometries, map } = await loadGlb(path)
  const [geometry] = geometries // each ship is a single mesh

  // Apply the rotations and scales stored in the file (it has one chain of nodes).
  const transform = new THREE.Matrix4()
  for (const node of json.nodes) {
    if (node.matrix) transform.multiply(new THREE.Matrix4().fromArray(node.matrix))
  }
  geometry.applyMatrix4(transform)

  geometry.center()
  geometry.rotateY(Math.PI / 2) // the models face +z; the game's ships face +x
  geometry.computeBoundingBox()
  const scale = LENGTH / (geometry.boundingBox.max.x - geometry.boundingBox.min.x)
  geometry.scale(scale, scale, scale)

  // Unlit, as authored: the shading is painted into the texture.
  return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide }))
}

const models = [] // team -> promise, so every ship on a team shares one model

/** Adds the team's hull to a ship once the model has loaded. */
export function addHull(ship, team) {
  models[team] ??= load(PATHS[team])
  models[team]
    .then((model) => {
      const hull = model.clone()
      hull.material = model.material.clone() // its own, so damage can scorch one ship
      hull.name = 'hull'
      ship.add(hull)
    })
    .catch((error) => console.error('Could not load ship model', error))
}
