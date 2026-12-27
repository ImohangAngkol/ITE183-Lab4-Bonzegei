// Applies each server snapshot to the on-screen display.
import { sounds } from '../audio.js'
import { $, showNotice } from '../dom.js'
import { addSpark } from '../render/sparks.js'
import { MAX_PLAYERS, TEAM_COLORS, TEAM_NAMES, WINNING_SCORE } from '../shared/constants.js'
import { flight, self, session, sprites } from '../state.js'
import { createLabel } from './labels.js'
import { updateLeaderboard, updateTeamScores } from './scoreboard.js'

function updateHealth(me) {
  const health = $('#health')
  health.hidden = false
  health.dataset.hp = me.hp + ' / 3'
  health.style.setProperty('--team', TEAM_COLORS[me.team])
  health.setAttribute('aria-label', `${TEAM_NAMES[me.team]} team, ${me.hp} of 3 health`)
  ;[...health.children].forEach((part, i) => part.classList.toggle('lost', i >= me.hp))
}

function updateEventBanner(text) {
  const banner = $('#event')
  if (banner.textContent === text) return
  banner.textContent = text
  banner.animate(
    [
      { opacity: 0, translate: '-50% -14px' },
      { opacity: 1, translate: '-50% 0' },
    ],
    350,
  )
}

function statusMessage({ countdown, scores }, me) {
  if (countdown) {
    return `${TEAM_NAMES[scores.indexOf(WINNING_SCORE)]} wins! New round in ${countdown}s`
  }
  return me.respawn ? `Respawning in ${me.respawn}s` : ''
}

// Sounds and screen effects for things that just happened to you.
function reactToOwnChanges(pilot, previous) {
  if (pilot.hp < previous.hp) {
    flight.shake = 14
    sounds.damaged()
    $('#health').animate(
      ['-52%', '-48%', '-51%', '-50%'].map((x) => ({ translate: x + ' 0' })),
      320,
    )
    $('#hurt').animate([{ opacity: 1 }, { opacity: 0 }], 450)
  }
  if (pilot.hits > previous.hits) {
    sounds.hit()
    $('#aim-box').animate([{ scale: 1.8, borderColor: '#ff5c5c' }, { scale: 1 }], 220)
  }
  if (pilot.cooldown > previous.cooldown + 1000) sounds.boost()
}

// Compares a pilot with the previous snapshot.
function updatePilot(pilot) {
  if (!sprites.has(pilot.id)) sprites.set(pilot.id, { ...pilot, label: createLabel(pilot) })
  const previous = sprites.get(pilot.id)
  if (pilot.id === session.id) reactToOwnChanges(pilot, previous)
  previous.hits = pilot.hits
  previous.cooldown = pilot.cooldown

  const color = TEAM_COLORS[pilot.team]
  if (!pilot.hp && previous.hp) {
    for (const c of ['#ffffff', '#ffb347', color]) addSpark(pilot, c, Math.random() * 180)
  }
  if (pilot.hp < previous.hp || pilot.points > previous.points) addSpark(pilot, color)
  if (!previous.hp && pilot.hp) {
    Object.assign(previous, { x: pilot.x, y: pilot.y, angle: pilot.angle })
  }
  previous.hp = pilot.hp
  previous.points = pilot.points
  previous.label.hidden = !pilot.hp
}

export function clearSprites() {
  for (const sprite of sprites.values()) sprite.label.remove()
  sprites.clear()
}

function removeDeparted(players) {
  for (const [id, sprite] of sprites) {
    if (players.some((p) => p.id === id)) continue
    sprite.label.remove()
    sprites.delete(id)
  }
}

export function updateHud() {
  const me = self()
  if (!me) return
  const { snapshot } = session
  updateHealth(me)
  $('caption').textContent = `Players ${snapshot.players.length}/${MAX_PLAYERS}`
  updateEventBanner(snapshot.event)
  showNotice(statusMessage(snapshot, me))
  updateTeamScores(snapshot)
  removeDeparted(snapshot.players)
  snapshot.players.forEach(updatePilot)
  updateLeaderboard(snapshot.players)
}
