// Mouse, pointer and keyboard input.
import { sounds, unlockAudio } from './audio.js'
import { actions, keys, releaseControls } from './controls.js'
import { $, canvas } from './dom.js'
import { wrapAngle } from './math.js'
import { flight, session } from './state.js'
import { isMenuOpen, isPointerLocked } from './ui/menu.js'

const ROLL_COOLDOWN_MS = 1200
const ROLL_KEYS = { q: -1, e: 1 }

function look(e) {
  // Upside down, yaw must run the other way so the mouse still steers the way it looks.
  const flip = Math.cos(flight.wantPitch) < 0 ? -1 : 1
  flight.wantYaw = wrapAngle(flight.wantYaw + e.movementX * 0.0022 * flip)
  flight.wantPitch = wrapAngle(flight.wantPitch - e.movementY * 0.0032)
}

function barrelRoll(dir) {
  if (!flight.aiming || performance.now() - flight.roll.start <= ROLL_COOLDOWN_MS) return
  flight.roll = { start: performance.now(), dir }
  actions.roll = dir
  if (flight.predicted) {
    flight.predicted.vx -= Math.sin(flight.yaw) * dir * 60
    flight.predicted.vy += Math.cos(flight.yaw) * dir * 60
  }
  sounds.roll()
}

function onKeyDown(e) {
  if (!session.key || isMenuOpen()) return
  if (e.code === 'Space') {
    e.preventDefault()
    if (!e.repeat) actions.boost = true
    return
  }
  if (e.key.startsWith('Arrow')) e.preventDefault()
  const key = e.key.toLowerCase()
  keys.add(key)
  if (ROLL_KEYS[key] && !e.repeat) barrelRoll(ROLL_KEYS[key])
}

function toggleLeaderboard(e) {
  if (e.key !== 'Tab' || !session.key || isMenuOpen()) return
  e.preventDefault()
  if (!e.repeat) $('table').hidden = !$('table').hidden
}

export function initInput() {
  canvas.onpointerdown = (e) => {
    if (!session.key) return
    unlockAudio()
    if (e.pointerType !== 'mouse') return canvas.setPointerCapture(e.pointerId)
    // The first click captures the mouse; later clicks shoot.
    if (!isPointerLocked()) canvas.requestPointerLock()
    else if (e.button === 0) actions.trigger = actions.tap = true
  }
  canvas.onpointermove = (e) => {
    if (isPointerLocked() || e.buttons) look(e)
  }
  window.onpointerup = () => (actions.trigger = false)
  window.onblur = releaseControls
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()))
  window.addEventListener('keydown', toggleLeaderboard)
}
