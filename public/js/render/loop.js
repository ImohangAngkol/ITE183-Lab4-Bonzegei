// The animation frame loop.
import { $ } from '../dom.js'
import { flight, session } from '../state.js'
import { updateEngineSound, updateMusic } from '../soundscape.js'
import { drawBoost } from '../ui/boost.js'
import { drawMap } from '../ui/minimap.js'
import { drawLabels } from '../ui/labels.js'
import { drawBolts } from './bolts.js'
import { drawBlasts } from './damage.js'
import { drawFlags } from './flags.js'
import { drawImpacts } from './impacts.js'
import { drawShips } from './ships.js'
import { drawSparks } from './sparks.js'
import { drawSpeedEffects } from './speed-effects.js'
import { camera, renderer, scene } from './stage.js'
import { updateObstacles } from './world.js'

const aimCross = $('#aim-cross')
const map = $('#map')
const aimBox = $('#aim-box')
let lastFrame = 0

function draw(time) {
  const dt = Math.min(100, time - lastFrame)
  lastFrame = time

  updateObstacles(dt) // first, so ships and aim use this frame's positions
  drawFlags(time)
  drawSparks(time)
  drawShips(dt)
  drawBolts() // after the ships: your bolts follow this frame's aim
  drawBlasts(dt)
  drawImpacts(dt)
  camera.updateMatrixWorld()
  drawLabels()

  flight.shake *= Math.exp(-dt / 100)
  aimCross.hidden = aimBox.hidden = !flight.aiming
  drawSpeedEffects(dt)
  map.hidden = !session.key
  drawMap()
  drawBoost(time)
  updateMusic()
  updateEngineSound()
  renderer.render(scene, camera)
  requestAnimationFrame(draw)
}

export const startRendering = () => requestAnimationFrame(draw)
