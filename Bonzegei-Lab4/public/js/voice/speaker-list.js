// The list of pilots who are talking right now.
import { $ } from '../dom.js'
import { TEAM_COLORS } from '../shared/constants.js'
import { micIcons } from './icons.js'

export const ALL_CHANNEL_COLOR = '#ffa63d'

export function showSpeakers(pilots, channel, problem) {
  const list = $('#speakers')
  list.replaceChildren(
    ...pilots.map((pilot) => {
      const row = document.createElement('div')
      row.innerHTML = micIcons.on
      row.append(pilot.label.textContent)
      row.style.color = channel === 'all' ? ALL_CHANNEL_COLOR : TEAM_COLORS[pilot.team]
      return row
    }),
  )
  if (problem) list.append(problem)
}
