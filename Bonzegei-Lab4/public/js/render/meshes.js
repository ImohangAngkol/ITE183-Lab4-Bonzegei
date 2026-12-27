// Factories for the 3D objects in the arena.
import { place, scene } from './stage.js'

export const ball = new THREE.SphereGeometry(1, 12, 8)

export const mesh = (geometry, color, options = {}) =>
  new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, flatShading: true, ...options }))

export const glow = (color) => ({ emissive: color, emissiveIntensity: 0.6 })

export function ring(radius, color, thickness = 3) {
  const m = mesh(new THREE.TorusGeometry(radius, thickness, 8, 64), color, glow(color))
  m.rotation.x = Math.PI / 2
  return m
}

export function glowSprite(color, size) {
  const texture = document.createElement('canvas')
  texture.width = texture.height = 64
  const context = texture.getContext('2d')
  const fill = context.createRadialGradient(32, 32, 0, 32, 32, 32)
  fill.addColorStop(0, '#ffffff')
  fill.addColorStop(0.3, color)
  fill.addColorStop(1, 'transparent')
  context.fillStyle = fill
  context.fillRect(0, 0, 64, 64)
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(texture),
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  )
  sprite.scale.setScalar(size)
  return sprite
}

export function makeFlag(color) {
  const group = new THREE.Group()
  const pole = mesh(new THREE.CylinderGeometry(2, 2, 70), '#ffffff')
  pole.position.y = 35
  const shape = new THREE.Shape()
  shape.moveTo(0, 0).lineTo(34, -11).lineTo(0, -24)
  const cloth = mesh(new THREE.ShapeGeometry(shape), color, {
    ...glow(color),
    side: THREE.DoubleSide,
  })
  cloth.position.y = 70
  group.add(pole, cloth)
  group.cloth = cloth
  group.scale.setScalar(2)
  scene.add(group)
  return group
}

/** The returned group is the hull; group.root also holds the shield and goes in the scene. */
export function makeShip(color) {
  const group = new THREE.Group()
  const body = mesh(new THREE.ConeGeometry(11, 46, 8).rotateZ(-Math.PI / 2), color, glow(color))
  const wings = mesh(new THREE.CylinderGeometry(22, 22, 4, 3).rotateY(-Math.PI / 2), color)
  wings.position.x = -6
  const cockpit = mesh(ball, '#ffffff')
  cockpit.scale.set(9, 6, 6)
  cockpit.position.set(2, 8, 0)
  group.flame = mesh(
    new THREE.ConeGeometry(6, 20, 8).rotateZ(Math.PI / 2),
    '#ffedab',
    glow('#ffb347'),
  )
  group.add(body, wings, cockpit, group.flame)
  group.shield = mesh(ball, color, { transparent: true, opacity: 0.22 })
  group.shield.scale.setScalar(32)
  group.pips = [0, 1, 2].map((i) => {
    const pip = mesh(new THREE.BoxGeometry(9, 4, 4), color, glow(color))
    pip.position.set(-14, 12, (i - 1) * 12)
    return pip
  })
  group.root = new THREE.Group()
  group.add(...group.pips)
  group.rotation.order = 'YZX'
  group.root.add(group, group.shield)
  group.root.scale.setScalar(2.5)
  scene.add(group.root)
  return group
}

/** Reuses pooled meshes for sparks instead of creating new ones every frame. */
export function drawDot(pool, i, color, x, y, z, size) {
  if (!pool[i]) scene.add((pool[i] = mesh(ball, color, glow(color))))
  const m = pool[i]
  m.material.color.set(color)
  m.material.emissive.set(color)
  m.scale.setScalar(size)
  place(m, x, y, z)
  m.visible = true
}
