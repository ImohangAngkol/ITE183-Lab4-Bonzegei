// The animation frame loop.
import { $ } from '../dom.js'
import { flight, session } from '../state.js'
import { drawMap } from '../ui/minimap.js'
import { drawLabels } from '../ui/labels.js'
import { drawBolts } from './bolts.js'
import { drawFlags } from './flags.js'
import { drawShips } from './ships.js'
import { drawSparks } from './sparks.js'
import { drawSpeedEffects } from './speed-effects.js'
import { camera, renderer, scene } from './stage.js'

const lead = $('#lead')
const map = $('#map')
const cross = $('#cross')
let lastFrame = 0

function draw(time) {
  const dt = Math.min(100, time - lastFrame)
  lastFrame = time

  drawFlags(time)
  drawBolts()
  drawSparks(time)
  drawShips(dt)
  camera.updateMatrixWorld()
  drawLabels()

  flight.shake *= Math.exp(-dt / 100)
  lead.hidden = !flight.aiming
  drawSpeedEffects(dt)
  map.hidden = cross.hidden = !session.key
  drawMap()
  renderer.render(scene, camera)
  requestAnimationFrame(draw)
}

export const startRendering = () => requestAnimationFrame(draw)
