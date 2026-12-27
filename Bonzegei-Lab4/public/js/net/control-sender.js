// Sends your controls and predicted position to the server.
import { actions, forwardAxis, strafeAxis } from '../controls.js'
import { flight, session } from '../state.js'

const SEND_EVERY_MS = 30
const REPEAT_AFTER_MS = 150 // unchanged input is re-sent this often

let previous = ''
let sentAt = 0
let busy = false

export function resetControlSender() {
  previous = ''
}

function buildMovePath() {
  const query = []
  const ship = flight.predicted
  if (ship) {
    query.push(`x=${ship.x.toFixed(0)}`, `y=${ship.y.toFixed(0)}`, `z=${ship.z.toFixed(0)}`)
  }
  query.push(
    `forward=${forwardAxis()}`,
    `strafe=${strafeAxis()}`,
    `yaw=${flight.yaw.toFixed(3)}`,
    `pitch=${flight.pitch.toFixed(3)}`,
  )
  if (actions.roll) query.push(`roll=${actions.roll}`)
  if (actions.boost) query.push('boost=1')
  if (actions.tap || actions.trigger) query.push('fire=1')
  return '/move?' + query.join('&')
}

export function startControlSender(getSource) {
  setInterval(async () => {
    if (!session.key || busy || !flight.aiming) return
    const path = buildMovePath()
    actions.boost = actions.tap = false
    actions.roll = 0
    if (path === previous && Date.now() - sentAt < REPEAT_AFTER_MS) return
    busy = true
    try {
      const source = getSource()
      if (source.move) source.move(path)
      else await fetch(path, { method: 'POST', headers: { 'x-player': session.key } })
      previous = path
      sentAt = Date.now()
    } catch {
      previous = ''
    } finally {
      busy = false
    }
  }, SEND_EVERY_MS)
}
