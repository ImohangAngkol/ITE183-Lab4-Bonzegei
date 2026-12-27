// Team scores, flag status and the Tab leaderboard.
import { $ } from '../dom.js'
import { TEAM_COLORS } from '../shared/constants.js'
import { session } from '../state.js'
import { displayName } from './labels.js'

let lastRows = ''

export function updateTeamScores({ flags, scores }) {
  flags.forEach((flag, team) => {
    const score = $('#s' + team)
    const status = $('#f' + team)
    if (score.textContent !== String(scores[team])) {
      score.textContent = scores[team]
      score.animate([{ scale: 2.2, color: '#fff' }, { scale: 1 }], 600)
    }
    status.textContent = flag.carrier ? 'Flag stolen' : flag.drop ? 'Flag dropped' : 'Flag home'
    status.classList.toggle('alert', Boolean(flag.carrier || flag.drop))
  })
}

export function updateLeaderboard(players) {
  const rows = [...players]
    .sort((a, b) => b.points - a.points)
    .map((p) => ({
      team: p.team,
      mine: p.id === session.id,
      cells: [displayName(p), p.captures, p.returns, p.kills, p.points],
    }))
  // Only rebuild the table when something in it changed.
  const stamp = JSON.stringify(rows)
  if (stamp === lastRows) return
  lastRows = stamp

  const body = $('tbody')
  body.replaceChildren()
  for (const { team, mine, cells } of rows) {
    const row = body.insertRow()
    row.style.color = TEAM_COLORS[team]
    if (mine) row.className = 'you'
    for (const value of cells) row.insertCell().textContent = value
  }
}
