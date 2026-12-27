// The list of pilots who are talking right now.
import { $ } from '../dom.js'
import { TEAM_COLORS } from '../shared/constants.js'
import { micIcons } from './icons.js'

export const ALL_CHANNEL_COLOR = '#ffa63d'

// Rows are kept between refreshes: re-adding one would replay its slide-in animation.
const rows = new Map() // pilot -> row
const note = document.createTextNode('')

function createRow() {
  const row = document.createElement('div')
  row.innerHTML = micIcons.on
  row.append('')
  return row
}

export function showSpeakers(pilots, channel, problem) {
  const list = $('#speakers')
  for (const [pilot, row] of rows) {
    if (pilots.includes(pilot)) continue
    row.remove()
    rows.delete(pilot)
  }
  for (const pilot of pilots) {
    let row = rows.get(pilot)
    if (!row) {
      row = createRow()
      rows.set(pilot, row)
      list.append(row)
    }
    const name = pilot.label.textContent
    if (row.lastChild.data !== name) row.lastChild.data = name
    row.style.color = channel === 'all' ? ALL_CHANNEL_COLOR : TEAM_COLORS[pilot.team]
  }
  if (note.data !== problem) note.data = problem
  if (list.lastChild !== note) list.append(note)
}
