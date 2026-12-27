// Renderer, scene, camera and lighting.
import { $, canvas, showNotice } from '../dom.js'
import { WORLD_DEPTH, WORLD_WIDTH } from '../shared/constants.js'

function createRenderer() {
  try {
    return new THREE.WebGLRenderer({ canvas, antialias: true })
  } catch (error) {
    $('form').hidden = true
    showNotice('WebGL unavailable. Enable hardware acceleration and reload.')
    throw error
  }
}

export const renderer = createRenderer()

export const scene = new THREE.Scene()
scene.background = new THREE.Color('#090e23') // shown until the skybox loads
// Space nebula skybox by Paul, CC BY 4.0 (see README).
new THREE.TextureLoader().load('assets/skybox.jpg', (sky) => {
  sky.mapping = THREE.EquirectangularReflectionMapping
  sky.colorSpace = THREE.SRGBColorSpace
  scene.background = sky
  scene.backgroundIntensity = 0.9 // dimmed slightly so ships and lasers stay readable
})

export const camera = new THREE.PerspectiveCamera(60, 16 / 9, 5, 20000)
camera.position.set(-850, 300, 0)
camera.lookAt(0, 100, 0)

const sun = new THREE.DirectionalLight('#ffffff', 2)
sun.position.set(-300, 800, 300)
scene.add(sun, new THREE.HemisphereLight('#bcd0ff', '#1a1030', 1.6))

/** The server's map x stays x, map y becomes depth (z) and altitude becomes height (y). */
export const place = (object, x, y, height = 150) =>
  object.position.set(x - WORLD_WIDTH / 2, height, y - WORLD_DEPTH / 2)

function fitToWindow() {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.setSize(window.innerWidth, window.innerHeight, false)
  camera.aspect = window.innerWidth / window.innerHeight
  camera.updateProjectionMatrix()
}
window.addEventListener('resize', fitToWindow)
fitToWindow()
