// How battered a ship looks: smoke at 2 health, fire at 1, and a violent explosion at 0.
import { sounds } from '../audio.js'
import { flight } from '../state.js'
import { emit } from './impacts.js'
import { camera, scene } from './stage.js'

const HULL_TINT = { 3: '#ffffff', 2: '#b4a49c', 1: '#80605a' } // scorching, by health
const HULL_SCALE = 2.5 // matches makeShip
// Effects on distant ships grow so they can still be read, up to this many times.
const MAX_SCALE = 2.4
const NORMAL_DISTANCE = 350 // about how far the camera sits from a ship it is watching
const JUMP = 600 // farther than this in one frame is a respawn, not flight
// Where the holes are, in the hull's own space (x points forward).
const WOUNDS = [
  [-6, 7, 11],
  [-17, 5, -10],
]

// Same fields as the asteroid effects. "inherit" is how much of the ship's speed a particle keeps.
const SMOKE = {
  life: 750,
  speed: 40,
  rise: 60,
  size: [12, 46],
  colors: ['#a39da8', '#7d7784'],
  opacity: 0.55,
  ragged: true,
  inherit: 0.85,
}
const BLACK_SMOKE = {
  life: 800,
  speed: 40,
  rise: 150, // climbs clear of the flames
  size: [14, 62],
  colors: ['#2b272d', '#453c40'],
  opacity: 0.55,
  ragged: true,
  inherit: 0.83,
}
const FLAME = {
  life: 320,
  speed: 80,
  rise: 70,
  size: [48, 14],
  colors: ['#ffd34d', '#ff8a1f', '#ff4310'],
  glow: true,
  ragged: true,
  inherit: 0.93,
}
const SPARK = {
  life: 380,
  speed: 300,
  size: [8, 2],
  colors: ['#fff1b0', '#ff9a2a'],
  glow: true,
  inherit: 0.9,
}

// How often each one leaves a damaged ship, in ms.
const LEAKS = {
  2: [
    [SMOKE, 80],
    [SPARK, 220],
  ],
  1: [
    [FLAME, 18],
    [BLACK_SMOKE, 75],
    [SPARK, 70],
  ],
}

const BLAST = [
  { count: 3, life: 220, speed: 30, size: [120, 420], colors: ['#ffffff', '#fff1c4'], glow: true },
  {
    count: 34,
    life: 750,
    speed: 330,
    size: [60, 140],
    colors: ['#ffe066', '#ff8a1f', '#ff3b0f'],
    glow: true,
    ragged: true,
    drag: 3,
  },
  {
    count: 40,
    life: 1100,
    speed: 900,
    size: [16, 3],
    colors: ['#fff1b0', '#ff7a1a'],
    glow: true,
    drag: 1.6,
  },
  {
    count: 22,
    life: 2000,
    speed: 190,
    size: [60, 230],
    colors: ['#2b272d', '#4a4247', '#6f6459'],
    opacity: 0.7,
    ragged: true,
    drag: 2,
  },
]
const debris = (color) => ({
  count: 14,
  life: 1600,
  speed: 520,
  size: [13, 7],
  colors: [color, '#3a3740', '#ff8a1f'],
  chip: true,
  drag: 0.7,
})
// Smaller blasts that follow the first, as the fuel goes up.
const AFTERSHOCK = [
  { count: 1, life: 160, speed: 0, size: [60, 220], colors: ['#ffe9b0'], glow: true },
  {
    count: 10,
    life: 500,
    speed: 200,
    size: [40, 100],
    colors: ['#ffd34d', '#ff5a10'],
    glow: true,
    ragged: true,
    drag: 3,
  },
]

const later = [] // aftershocks still to go off
const waves = [] // expanding shock rings
const waveShape = new THREE.RingGeometry(0.88, 1, 40)
const still = new THREE.Vector3()

const burst = (kinds, at, velocity) => {
  for (const kind of kinds) {
    for (let i = 0; i < kind.count; i++) emit(kind, at, still, 1, velocity)
  }
}

function tint(ship, hp) {
  const hull = ship.getObjectByName('hull')
  if (!hull) return // still loading
  hull.material.color.set(HULL_TINT[hp] ?? HULL_TINT[3])
  // A dying ship flickers from the fire inside.
  if (hp === 1 && Math.random() < 0.12) hull.material.color.set('#ff9a5c')
}

/** Call every frame for a living ship, once it has been placed. */
export function drawDamage(ship, hp, dt, mine) {
  const at = ship.root.position
  const velocity = ship.lastAt ? at.clone().sub(ship.lastAt) : new THREE.Vector3()
  if (velocity.length() > JUMP) velocity.set(0, 0, 0)
  velocity.multiplyScalar(1000 / Math.max(dt, 1)) // units per second
  ship.lastAt = at.clone()
  ship.velocity = velocity
  tint(ship, hp)
  if (!LEAKS[hp] || !ship.root.visible) return
  ship.root.updateMatrixWorld(true)
  ship.leaks ??= new Map()
  const far = camera.position.distanceTo(at) / NORMAL_DISTANCE
  const scale = mine ? 1 : Math.max(1, Math.min(MAX_SCALE, far))
  for (const [kind, every] of LEAKS[hp]) {
    let due = (ship.leaks.get(kind) ?? 0) + dt / every
    for (; due >= 1; due--) {
      // The second hole only opens up on the last hit.
      const wound = WOUNDS[hp === 1 ? Math.floor(Math.random() * WOUNDS.length) : 0]
      const origin = ship.localToWorld(new THREE.Vector3(...wound))
      emit(kind, origin, still, scale, velocity)
    }
    ship.leaks.set(kind, due)
  }
}

/** Blows a ship apart where it was last drawn. */
export function destroyShip(ship, color) {
  const at = ship.root.position.clone()
  const velocity = ship.velocity?.clone().multiplyScalar(0.2) ?? still
  burst([...BLAST, debris(color)], at, velocity)
  for (const delay of [110, 230, 390]) {
    const offset = new THREE.Vector3().randomDirection().multiplyScalar(26 * HULL_SCALE)
    later.push({ delay, at: at.clone().add(offset) })
  }
  const wave = new THREE.Mesh(
    waveShape,
    new THREE.MeshBasicMaterial({
      color: '#ffd9a0',
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  )
  wave.position.copy(at)
  scene.add(wave)
  waves.push({ mesh: wave, age: 0 })
  // Louder and shakier the closer it is.
  const near = Math.max(0, 1 - camera.position.distanceTo(at) / 4000)
  flight.shake = Math.max(flight.shake, 60 * near)
  sounds.explode(near)
  ship.lastAt = undefined
}

export function drawBlasts(dt) {
  for (let i = later.length - 1; i >= 0; i--) {
    later[i].delay -= dt
    if (later[i].delay <= 0) burst(AFTERSHOCK, later.splice(i, 1)[0].at, still)
  }
  for (let i = waves.length - 1; i >= 0; i--) {
    const wave = waves[i]
    wave.age += dt
    const t = wave.age / 500
    if (t >= 1) {
      scene.remove(wave.mesh)
      wave.mesh.material.dispose()
      waves.splice(i, 1)
      continue
    }
    wave.mesh.scale.setScalar(40 + 560 * Math.sqrt(t))
    wave.mesh.material.opacity = 0.8 * (1 - t)
    wave.mesh.quaternion.copy(camera.quaternion)
  }
}
