// Name tags that float above each ship.
import { $ } from '../dom.js'
import { pinToScreen } from '../render/aim.js'
import { camera } from '../render/stage.js'
import { TEAM_COLORS, WORLD_DEPTH, WORLD_WIDTH } from '../shared/constants.js'
import { session, sprites } from '../state.js'

export const displayName = (pilot) => pilot.name + (pilot.id === session.id ? ' (you)' : '')

export function createLabel(pilot) {
  const label = document.createElement('span')
  label.textContent = displayName(pilot)
  label.style.color = TEAM_COLORS[pilot.team]
  $('#labels').append(label)
  return label
}

export function drawLabels() {
  for (const pilot of session.snapshot.players) {
    const sprite = sprites.get(pilot.id)
    if (!sprite) continue
    const at = new THREE.Vector3(
      sprite.x - WORLD_WIDTH / 2,
      sprite.z + 70,
      sprite.y - WORLD_DEPTH / 2,
    ).project(camera)
    const onScreen = at.z < 1 && Math.abs(at.x) < 1 && Math.abs(at.y) < 1
    sprite.label.style.visibility = onScreen && !sprite.arriving ? '' : 'hidden'
    pinToScreen(sprite.label, at)
  }
}
