// Top-down map in the corner.
import { $ } from '../dom.js'
import { TEAM_COLORS, WORLD_DEPTH, WORLD_WIDTH } from '../shared/constants.js'
import { flight, self, session } from '../state.js'

const map = $('#map')
const pen = map.getContext('2d')

const toMap = (o) => [(o.x / WORLD_WIDTH) * map.width, (o.y / WORLD_DEPTH) * map.height]

function drawPilot(pilot, me) {
  const mine = pilot.id === session.id
  const [x, y] = toMap(pilot)
  pen.save()
  pen.translate(x, y)
  const upsideDown = Math.cos(pilot.pitch) < 0
  pen.rotate((mine ? flight.yaw : pilot.angle) + (upsideDown ? Math.PI : 0))
  pen.fillStyle = mine ? '#ffffff' : TEAM_COLORS[pilot.team]
  pen.beginPath()
  pen.moveTo(9, 0)
  pen.lineTo(-6, 6)
  pen.lineTo(-6, -6)
  pen.fill()
  pen.restore()
  // Arrow shows whether a pilot is above or below you.
  if (me && Math.abs(pilot.z - me.z) > 150) {
    pen.fillText(pilot.z > me.z ? '▲' : '▼', x + 7, y - 4)
  }
}

export function drawMap() {
  const me = self()
  pen.clearRect(0, 0, map.width, map.height)
  session.snapshot.flags.forEach((flag, team) => {
    const [x, y] = toMap(flag)
    pen.strokeStyle = TEAM_COLORS[team]
    pen.strokeRect(x - 6, y - 6, 12, 12)
  })
  for (const pilot of session.snapshot.players) {
    if (pilot.hp) drawPilot(pilot, me)
  }
}
