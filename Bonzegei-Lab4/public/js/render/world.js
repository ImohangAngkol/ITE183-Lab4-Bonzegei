// The static arena: floor, boundary, bases, obstacles and stars.
import {
  MAP_SCALE,
  BASES,
  TEAM_COLORS,
  WORLD_CEILING,
  WORLD_DEPTH,
  WORLD_WIDTH,
} from '../shared/constants.js'
import { flight } from '../state.js'
import { mesh, ring } from './meshes.js'
import { clearShips } from './ships.js'
import { place, scene } from './stage.js'

let world

function addFloor() {
  TEAM_COLORS.forEach((_, team) => {
    const half = mesh(
      new THREE.BoxGeometry(WORLD_WIDTH / 2, 20, WORLD_DEPTH),
      team ? '#2a1630' : '#0f2a3c',
      { transparent: true, opacity: 0.25, depthWrite: false },
    )
    place(half, WORLD_WIDTH / 4 + (team * WORLD_WIDTH) / 2, WORLD_DEPTH / 2, -20)
    world.add(half)
  })
}

function addBoundary() {
  const grid = new THREE.GridHelper(WORLD_WIDTH, 60 * MAP_SCALE, '#45547e', '#2a355c')
  grid.scale.z = WORLD_DEPTH / WORLD_WIDTH
  grid.position.y = -8
  const bounds = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(WORLD_WIDTH, WORLD_CEILING, WORLD_DEPTH)),
    new THREE.LineBasicMaterial({ color: '#45547e' }),
  )
  bounds.position.y = WORLD_CEILING / 2
  world.add(bounds)
  world.add(grid)
}

function addBases(bases) {
  bases.forEach(({ x, y, z }, team) => {
    for (const radius of [150, 185]) {
      const m = ring(radius * MAP_SCALE, TEAM_COLORS[team])
      place(m, x, y, z - 25)
      world.add(m)
    }
  })
}

function rockAppearance(kind, r) {
  if (kind === 'crystal') {
    return {
      geometry: new THREE.OctahedronGeometry(r),
      color: '#b98cff',
      options: { emissive: '#6a2fd0', emissiveIntensity: 0.8 },
    }
  }
  if (kind === 'planet') {
    return { geometry: new THREE.IcosahedronGeometry(r, 3), color: '#d9825b' }
  }
  return { geometry: new THREE.IcosahedronGeometry(r, 1), color: '#66719f' }
}

function addObstacles(rocks) {
  for (const { x, y, z, r, kind } of rocks) {
    const { geometry, color, options } = rockAppearance(kind, r)
    const rock = mesh(geometry, color, options)
    place(rock, x, y, z)
    rock.rotation.set(x, y, r)
    world.add(rock)
    if (kind === 'planet') {
      const belt = ring(r * 1.5, '#ffd9a0', 8)
      place(belt, x, y, z)
      world.add(belt)
    }
  }
}

function addStars() {
  const points = []
  for (let i = 0; i < 3000; i++) {
    points.push(
      (Math.random() - 0.5) * 14000 * MAP_SCALE,
      -300 - Math.random() * 2000,
      (Math.random() - 0.5) * 10000 * MAP_SCALE,
    )
  }
  const stars = new THREE.BufferGeometry()
  stars.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  world.add(new THREE.Points(stars, new THREE.PointsMaterial({ color: '#cceaff', size: 3 })))
}

/** (Re)builds the arena. Called on load and again with server data after joining. */
export function buildWorld(bases = BASES, rocks = []) {
  flight.obstacles = rocks
  flight.predicted = null
  if (world) {
    scene.remove(world)
    world.traverse((o) => o.geometry?.dispose())
  }
  clearShips()
  world = new THREE.Group()
  addFloor()
  addBoundary()
  addBases(bases)
  addObstacles(rocks)
  addStars()
  scene.add(world)
}
