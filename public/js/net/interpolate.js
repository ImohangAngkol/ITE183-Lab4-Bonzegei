// Draws other ships slightly in the past, gliding between server updates so uneven delivery
// does not look like teleporting.
import { wrapAngle } from '../math.js'

const MIN_DELAY = 70 // ms behind the fastest update
const MAX_DELAY = 400
const MAX_GUESS = 200 // ms to keep a ship moving when updates stop arriving
const JUMP = 1500 // farther than this between updates is a respawn, not flight

let samples = []
let offset // server clock minus browser clock, taken from the fastest recent update
let delay
let shown // the server time being drawn
let shownAt

export function resetSamples() {
  samples = []
  offset = shown = undefined
}

export function record({ time, players }) {
  const raw = time - performance.now()
  if (offset === undefined || Math.abs(raw - offset) > 2000) {
    resetSamples()
    offset = raw
    delay = 100
  }
  offset = Math.max(raw, offset - 0.5)
  // Grows at once when an update is late, then shrinks slowly.
  delay = Math.min(MAX_DELAY, Math.max(delay - 1, MIN_DELAY + offset - raw))
  samples.push({ time, players: new Map(players.map((p) => [p.id, p])) })
  if (samples.length > 40) samples.shift()
}

// Eases toward the target so that a change in delay never makes ships jump.
function renderTime() {
  const now = performance.now()
  const target = now + offset - delay
  if (shown === undefined || Math.abs(target - shown) > 1000) shown = target
  else shown += (now - shownAt) * Math.max(0.5, Math.min(1.5, 1 + (target - shown) / 500))
  shownAt = now
  return shown
}

/** Where to draw a pilot this frame, or null if there is nothing to go on yet. */
export function sampleShip(id) {
  if (samples.length < 2) return null
  const time = renderTime()
  let i = samples.length - 1
  while (i > 1 && samples[i - 1].time > time) i--
  const from = samples[i - 1]
  const to = samples[i]
  const a = from.players.get(id)
  const b = to.players.get(id)
  if (!a || !b) return null
  if (Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) > JUMP) return b
  const t = (Math.min(time, to.time + MAX_GUESS) - from.time) / (to.time - from.time || 1)
  const mix = Math.max(0, t)
  return {
    x: a.x + (b.x - a.x) * mix,
    y: a.y + (b.y - a.y) * mix,
    z: a.z + (b.z - a.z) * mix,
    angle: a.angle + wrapAngle(b.angle - a.angle) * mix,
  }
}
