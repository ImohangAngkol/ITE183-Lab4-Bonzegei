// Team flags and the marker under a dropped flag.
import { TEAM_COLORS } from '../shared/constants.js'
import { session, sprites } from '../state.js'
import { makeFlag, ring } from './meshes.js'
import { place, scene } from './stage.js'

const flags = TEAM_COLORS.map(makeFlag)
const dropMarkers = TEAM_COLORS.map(() => ring(34, '#ffd36c'))
scene.add(...dropMarkers)

export function drawFlags(time) {
  flags.forEach((model, team) => {
    const flag = session.snapshot.flags[team]
    model.visible = Boolean(flag)
    dropMarkers[team].visible = Boolean(flag?.drop)
    if (!flag) return
    const carrier = flag.carrier && sprites.get(flag.carrier)
    place(
      model,
      carrier ? carrier.x : flag.x,
      carrier ? carrier.y : flag.y,
      carrier ? carrier.z + 10 : flag.z - 25,
    )
    model.cloth.rotation.y = Math.sin(time / 200) * 0.35
    if (flag.drop) place(dropMarkers[team], flag.x, flag.y, flag.z - 18)
  })
}
