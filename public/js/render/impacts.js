// Explosions where bolts strike asteroids: a flash, fire, a dust cloud and flying rock chips.
import { WORLD_DEPTH, WORLD_WIDTH } from '../shared/constants.js'
import { session } from '../state.js'
import { scene } from './stage.js'

const MAX_PARTICLES = 900 // the oldest are replaced first

// Raise for finer pixels, lower for chunkier ones.
const PIXELS = 8 // texture width and height
const STEPS = 4 // levels that size and fade jump between

// A round blob of hard-edged square pixels. A ragged one has gaps and shades for smoke and fire.
function pixelTexture(ragged) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = PIXELS
  const context = canvas.getContext('2d')
  const half = PIXELS / 2
  for (let x = 0; x < PIXELS; x++) {
    for (let y = 0; y < PIXELS; y++) {
      const edge = Math.hypot(x + 0.5 - half, y + 0.5 - half) / half
      if (edge > 1 || (ragged && edge > 0.55 && Math.random() < 0.45)) continue
      const shade = ragged ? [255, 205, 160][Math.floor(Math.random() * 3)] : 255
      context.fillStyle = `rgb(${shade},${shade},${shade})`
      context.fillRect(x, y, 1, 1)
    }
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.magFilter = texture.minFilter = THREE.NearestFilter // no smoothing
  texture.generateMipmaps = false
  return texture
}

const solid = pixelTexture(false)
const ragged = pixelTexture(true)
const chipShape = new THREE.BoxGeometry(1.4, 1.4, 1.4)
const stepped = (value) => Math.ceil(value * STEPS) / STEPS

// life in ms, speed in units per second, size from start to end, drag per second.
const KINDS = {
  flash: { count: 1, life: 140, speed: 0, size: [60, 190], colors: ['#fff6d5'], glow: true },
  fire: {
    ragged: true,
    count: 12,
    life: 420,
    speed: 190,
    size: [34, 80],
    colors: ['#ffd34d', '#ff8a1f', '#ff4310'],
    glow: true,
    drag: 4,
  },
  embers: {
    count: 16,
    life: 650,
    speed: 420,
    size: [11, 2],
    colors: ['#ffe08a', '#ff7a1a'],
    glow: true,
    drag: 2,
  },
  dust: {
    ragged: true,
    count: 10,
    life: 1300,
    speed: 110,
    size: [40, 150],
    colors: ['#8d8793', '#6f6459', '#a49a8c'],
    opacity: 0.6,
    drag: 2.5,
  },
  chips: {
    count: 9,
    life: 900,
    speed: 260,
    size: [8, 4],
    colors: ['#77707f', '#59515f'],
    chip: true,
    drag: 0.8,
  },
}

const particles = []
const spare = { true: [], false: [] } // unused objects, by "is it a rock chip"
const seen = new Set() // impacts already drawn

function createObject(kind) {
  if (kind.chip) {
    return new THREE.Mesh(chipShape, new THREE.MeshStandardMaterial({ flatShading: true }))
  }
  return new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false }))
}

function retire(particle) {
  scene.remove(particle.object)
  spare[Boolean(particle.kind.chip)].push(particle.object)
}

/** Launches one particle. "carry" is the velocity of whatever it came from. */
export function emit(kind, origin, normal, scale, carry) {
  if (particles.length >= MAX_PARTICLES) retire(particles.shift())
  const object = spare[Boolean(kind.chip)].pop() ?? createObject(kind)
  const color = kind.colors[Math.floor(Math.random() * kind.colors.length)]
  object.material.color.set(color)
  if (!kind.chip) {
    object.material.map = kind.ragged ? ragged : solid
    object.material.blending = kind.glow ? THREE.AdditiveBlending : THREE.NormalBlending
    object.material.needsUpdate = true
  }
  // Spray in every direction, biased away from the rock's surface.
  const velocity = new THREE.Vector3()
    .randomDirection()
    .addScaledVector(normal, 1.1)
    .normalize()
    .multiplyScalar(scale * kind.speed * (0.35 + Math.random() * 0.65))
  velocity.y += kind.rise ?? 0
  if (carry) velocity.addScaledVector(carry, kind.inherit ?? 1)
  object.position.copy(origin).addScaledVector(normal, 8)
  object.scale.setScalar(scale * kind.size[0])
  scene.add(object)
  particles.push({
    kind,
    object,
    velocity,
    scale,
    age: 0,
    life: kind.life * (0.7 + Math.random() * 0.3),
  })
}

/** at is a map position; (nx, ny, nz) points out of the rock that was hit. */
export function explode({ x, y, z, nx, ny, nz, breaks }) {
  const scale = breaks ? 2 : 1 // a rock breaking apart goes off bigger
  const origin = new THREE.Vector3(x - WORLD_WIDTH / 2, z, y - WORLD_DEPTH / 2)
  const normal = new THREE.Vector3(nx, nz, ny)
  for (const kind of Object.values(KINDS)) {
    for (let i = 0; i < kind.count; i++) emit(kind, origin, normal, scale)
  }
}

function animate(particle, dt) {
  const { kind, object, velocity, life, scale } = particle
  const t = particle.age / life
  velocity.multiplyScalar(Math.exp((-(kind.drag || 0) * dt) / 1000))
  object.position.addScaledVector(velocity, dt / 1000)
  object.scale.setScalar(
    scale * (kind.size[0] + (kind.size[1] - kind.size[0]) * stepped(Math.sqrt(t))),
  )
  if (kind.chip) {
    object.rotation.x += dt * 0.012
    object.rotation.y += dt * 0.009
  } else {
    object.material.opacity = (kind.opacity || 1) * stepped(1 - t * t)
  }
}

export function drawImpacts(dt) {
  for (const impact of session.snapshot.impacts ?? []) {
    if (seen.has(impact.n)) continue
    seen.add(impact.n)
    if (seen.size > 200) seen.delete(seen.values().next().value)
    explode(impact)
  }
  for (let i = particles.length - 1; i >= 0; i--) {
    const particle = particles[i]
    particle.age += dt
    if (particle.age < particle.life) animate(particle, dt)
    else retire(...particles.splice(i, 1))
  }
}
