// Short bursts of particles for hits, tags and scores.
import { drawDot } from './meshes.js'

const DURATION_MS = 430
const bursts = []
const pool = []

export function addSpark({ x, y, z }, color, delay = 0) {
  bursts.push({ x, y, z, color, start: performance.now() + delay })
}

export function drawSparks(time) {
  for (const dot of pool) dot.visible = false
  let used = 0
  for (let i = bursts.length - 1; i >= 0; i--) {
    const { x, y, z, start, color } = bursts[i]
    const age = (time - start) / DURATION_MS
    if (age >= 1) {
      bursts.splice(i, 1)
      continue
    }
    for (let j = 0; j < 12; j++) {
      const angle = (j * Math.PI) / 6
      const radius = 15 + 55 * age
      drawDot(
        pool,
        used++,
        j % 2 ? '#ffedab' : color,
        x + radius * Math.cos(angle),
        y + radius * Math.sin(angle),
        z + ((j % 3) - 1) * radius * 0.6,
        6 * (1 - age),
      )
    }
  }
}
