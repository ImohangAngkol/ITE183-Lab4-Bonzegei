// Boost gauge: a tank that drains while boosting and is poured full again while recharging.
import { $ } from '../dom.js'
import { BOOST_THRESHOLD, TEAM_COLORS } from '../shared/constants.js'
import { self, session } from '../state.js'

const COOLDOWN_MS = 3000 // matches BOOST_COOLDOWN_MS on the server
const SIZE = 64 // the gauge's viewBox

const gauge = $('#boost')
const surfaces = gauge.querySelectorAll('.liquid')
const stream = gauge.querySelector('.stream')
const drops = gauge.querySelector('.drops')
const calm = window.matchMedia('(prefers-reduced-motion: reduce)')

// 1 is full. The tank empties over the boost itself, then refills until boost is ready again.
function tankLevel(cooldown) {
  if (cooldown > BOOST_THRESHOLD) {
    return (cooldown - BOOST_THRESHOLD) / (COOLDOWN_MS - BOOST_THRESHOLD)
  }
  return 1 - cooldown / BOOST_THRESHOLD
}

// The liquid from its wavy surface down to the bottom of the tank.
function liquidPath(level, time, amplitude) {
  const top = SIZE * (1 - level)
  let path = `M0 ${SIZE}`
  for (let x = 0; x <= SIZE; x += 4) {
    const wave = Math.sin(x / 7 + time / 110) + 0.5 * Math.sin(x / 4 - time / 70)
    path += ` L${x} ${(top + wave * amplitude).toFixed(1)}`
  }
  return path + ` L${SIZE} ${SIZE} Z`
}

export function drawBoost(time) {
  const me = self()
  gauge.hidden = !session.key || !me || !me.hp
  if (gauge.hidden) return

  const boosting = me.cooldown > BOOST_THRESHOLD
  const pouring = me.cooldown > 0 && !boosting
  const level = Math.max(0, Math.min(1, tankLevel(me.cooldown)))
  const full = me.cooldown <= 0
  const amplitude = calm.matches || full ? 0 : pouring ? 2.2 : 1.4
  const path = liquidPath(level, time, amplitude)
  for (const surface of surfaces) surface.setAttribute('d', path)

  // The stream falls from the lid to the surface, wobbling a little, with splashes where it lands.
  const splashing = pouring && !calm.matches
  stream.style.display = drops.style.display = splashing ? '' : 'none'
  if (splashing) {
    const top = SIZE * (1 - level)
    stream.setAttribute('width', (5 + Math.sin(time / 45)).toFixed(1))
    stream.setAttribute('height', top + 2)
    ;[...drops.children].forEach((drop, i) => {
      const t = (time / 320 + i / 4) % 1
      const side = i % 2 ? 1 : -1
      drop.setAttribute('cx', 47 + side * (3 + t * 9))
      drop.setAttribute('cy', top - Math.sin(t * Math.PI) * 9)
    })
  }

  gauge.style.setProperty('--team', TEAM_COLORS[me.team])
  gauge.classList.toggle('ready', full)
  const label = full ? 'Boost ready' : boosting ? 'Boosting' : 'Boost recharging'
  if (gauge.getAttribute('aria-label') !== label) gauge.setAttribute('aria-label', label)
}
