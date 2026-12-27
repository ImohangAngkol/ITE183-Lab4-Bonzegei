// The static arena: floor, boundary, bases, obstacles and stars.
import {
  MAP_SCALE,
  BASES,
  TEAM_COLORS,
  WORLD_CEILING,
  WORLD_DEPTH,
  WORLD_WIDTH,
} from '../shared/constants.js'
import { driftRock } from '../shared/drift.js'
import { flight, session } from '../state.js'
import { loadAsteroids } from './asteroids.js'
import { mesh, ring } from './meshes.js'
import { clearShips } from './ships.js'
import { place, scene } from './stage.js'

let world
let obstacleMeshes = [] // same order as flight.obstacles
let clockOffset // server time minus browser time
let clockSample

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

function addObstacles(rocks) {
  const group = world // the arena may be rebuilt before the models arrive
  loadAsteroids()
    .then(({ geometries, material }) => {
      if (group !== world) return
      // Destructible rocks are tinted warm so players can pick them out.
      const breakable = material.clone()
      breakable.color.set('#ffc08a')
      breakable.emissive.set('#3a1c08')
      obstacleMeshes = rocks.map(({ x, y, z, r, model, small }) => {
        const rock = new THREE.Mesh(geometries[model], small ? breakable : material)
        rock.scale.setScalar(r)
        place(rock, x, y, z)
        rock.rotation.set(x, y, z)
        group.add(rock)
        return rock
      })
    })
    .catch((error) => console.error('Could not load asteroids', error))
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
  obstacleMeshes = []
  clockOffset = clockSample = undefined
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

// The server's clock as estimated here, smoothed so that network jitter does not shake the rocks.
function serverTime() {
  const { time } = session.snapshot
  const now = performance.now()
  if (time !== undefined && time !== clockSample) {
    clockSample = time
    const offset = time - now
    const jumped = clockOffset === undefined || Math.abs(offset - clockOffset) > 1000
    clockOffset = jumped ? offset : clockOffset + (offset - clockOffset) * 0.05
  }
  return now + (clockOffset ?? 0)
}

/** Every frame: drifts and spins the asteroids, and hides the broken ones. */
export function updateObstacles(dt) {
  const time = serverTime()
  const broken = new Set(session.snapshot.broken)
  flight.obstacles.forEach((rock, i) => {
    driftRock(rock, time)
    rock.gone = broken.has(i)
    const model = obstacleMeshes[i]
    if (!model) return
    model.visible = !rock.gone
    place(model, rock.x, rock.y, rock.z)
    // Each spins its own way; bigger ones turn more slowly.
    const spin = (dt / 1000) * Math.min(1.2, 40 / rock.r)
    model.rotation.x += spin * Math.sin(i * 1.7)
    model.rotation.y += spin * Math.cos(i * 2.3)
  })
}
