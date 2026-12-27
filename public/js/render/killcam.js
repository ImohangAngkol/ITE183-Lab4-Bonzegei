// While you are down, watch the ship that destroyed you from the front, live.
import { $ } from '../dom.js'
import { TEAM_COLORS } from '../shared/constants.js'
import { self, session, sprites } from '../state.js'
import { watchShip } from './camera.js'

const WRECK_MS = 900 // watch your own ship blow up first

const panel = $('#killcam')
const main = $('main')
let downSince
let shown = '' // the panel as last drawn

function draw({ name, team, hp, points, kills, captures }) {
  const next = [name, team, hp, points, kills, captures].join('|')
  if (next === shown) return
  shown = next
  panel.style.setProperty('--team', TEAM_COLORS[team])
  panel.querySelector('strong').textContent = name
  panel.querySelector('.health').setAttribute('aria-label', `${hp} of 3 health`)
  panel.querySelectorAll('.health i').forEach((part, i) => part.classList.toggle('lost', i >= hp))
  panel.querySelector('[data-stat=points]').textContent = points
  panel.querySelector('[data-stat=kills]').textContent = kills
  panel.querySelector('[data-stat=captures]').textContent = captures
}

function toggle(on) {
  panel.hidden = !on
  main.classList.toggle('killcam', on)
}

/** Call every frame, after all ships have moved. "ships" maps pilot ID to 3D model. */
export function updateKillcam(ships) {
  const me = self()
  if (!me || me.hp) {
    downSince = undefined
    return toggle(false)
  }
  downSince ??= performance.now()
  const killer = session.snapshot.players.find((p) => p.id === me.killer)
  if (!killer || performance.now() - downSince < WRECK_MS) return toggle(false)
  toggle(true)
  draw(killer)
  // If they are destroyed too, the camera stays where it last saw them.
  const ship = ships.get(killer.id)
  const sprite = sprites.get(killer.id)
  if (killer.hp && ship && sprite) watchShip(ship, sprite.angle)
}
