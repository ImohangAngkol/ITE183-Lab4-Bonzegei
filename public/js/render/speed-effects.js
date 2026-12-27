// World-space dust and screen-space warp lines that grow the faster you fly.
import { $ } from '../dom.js'
import { BOOST_THRESHOLD } from '../shared/constants.js'
import { flight, self } from '../state.js'
import { camera, scene } from './stage.js'

const DUST_COUNT = 1400
const DUST_BOX = 1400

const specks = Array.from({ length: DUST_COUNT }, () =>
  new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(
    DUST_BOX,
  ),
)
const dust = new THREE.LineSegments(
  new THREE.BufferGeometry().setAttribute(
    'position',
    new THREE.BufferAttribute(new Float32Array(DUST_COUNT * 6), 3),
  ),
  new THREE.LineBasicMaterial({ color: '#bfe0ff', transparent: true, opacity: 0.7 }),
)
dust.frustumCulled = false
scene.add(dust)

const ink = $('#warp').getContext('2d')
const rays = Array.from({ length: 220 }, () => ({
  a: Math.random() * Math.PI * 2,
  d: Math.random(),
}))
let power = 0

function updateDust(motion, stretch) {
  const points = dust.geometry.attributes.position
  specks.forEach((speck, i) => {
    // Wrap each speck into a box around the camera.
    for (const axis of ['x', 'y', 'z']) {
      const offset = speck[axis] - camera.position[axis] + DUST_BOX / 2
      const wrapped = ((offset % DUST_BOX) + DUST_BOX) % DUST_BOX
      speck[axis] = camera.position[axis] + wrapped - DUST_BOX / 2
    }
    points.setXYZ(i * 2, speck.x, speck.y, speck.z)
    points.setXYZ(
      i * 2 + 1,
      speck.x - (motion?.vx || 0) * stretch - 1,
      speck.y - (motion?.vz || 0) * stretch,
      speck.z - (motion?.vy || 0) * stretch,
    )
  })
  points.needsUpdate = true
}

function drawWarp(dt) {
  ink.clearRect(0, 0, 576, 324)
  if (power < 0.03) return
  ink.globalCompositeOperation = 'lighter'
  const tint = ink.createRadialGradient(288, 162, 60, 288, 162, 340)
  tint.addColorStop(0, 'transparent')
  tint.addColorStop(1, `rgba(70, 130, 255, ${power * 0.55})`)
  ink.fillStyle = tint
  ink.fillRect(0, 0, 576, 324)
  for (const ray of rays) {
    ray.d = (ray.d + (dt / 1000) * (0.5 + power * 2.5) * (0.3 + ray.d)) % 1
    const near = 50 + ray.d * 320
    const far = near + 8 + power * power * 150 * ray.d
    ink.strokeStyle = `rgba(190, 225, 255, ${Math.min(1, power * 1.3) * ray.d})`
    ink.lineWidth = 0.5 + power * 1.8 * ray.d
    ink.beginPath()
    ink.moveTo(288 + Math.cos(ray.a) * near, 162 + Math.sin(ray.a) * near)
    ink.lineTo(288 + Math.cos(ray.a) * far, 162 + Math.sin(ray.a) * far)
    ink.stroke()
  }
}

export function drawSpeedEffects(dt) {
  const me = self()
  const motion = me?.hp ? flight.predicted : null
  const boosting = Boolean(motion) && me.cooldown > BOOST_THRESHOLD
  updateDust(motion, boosting ? 12 : 4)
  const target = boosting ? 1 : Math.min(0.45, (motion?.speed || 0) / 100)
  power += (target - power) * (1 - Math.exp(-dt / (boosting ? 90 : 260)))
  power = Math.max(power, flight.warp) // full streaks while dropping out of warp
  drawWarp(dt)
}
