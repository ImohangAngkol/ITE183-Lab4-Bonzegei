// The lobby: lists open games and lets you create or join one.
import { $ } from '../dom.js'
import { joinMatch } from '../net/match-connection.js'

const REFRESH_MS = 2000

const lobby = $('#lobby')
const list = $('#games')
const status = $('#lobby-status')
const title = $('#game-name')
let pilot = ''
let timer
let shown = '' // the list as last drawn, so buttons are not rebuilt under the mouse

const fetchGames = () =>
  window.onlineMatch?.games() ?? fetch('/games').then((res) => res.json())

function draw(games) {
  const next = JSON.stringify(games)
  if (next === shown) return
  shown = next
  list.replaceChildren(
    ...games.map(({ id, name, players, max, scores }) => {
      const row = document.createElement('button')
      row.textContent = `${name} · ${players}/${max} · ${scores[0]}–${scores[1]}`
      row.disabled = players >= max
      row.onclick = () => enter({ room: id })
      return row
    }),
  )
  if (!games.length) list.textContent = 'No games yet. Create the first one.'
}

async function refresh() {
  clearTimeout(timer)
  try {
    draw(await fetchGames())
  } catch {
    shown = ''
    list.textContent = 'Cannot reach the server. Retrying...'
  }
  if (!lobby.hidden) timer = setTimeout(refresh, REFRESH_MS)
}

function enter(choice) {
  lobby.hidden = true
  clearTimeout(timer)
  joinMatch({ name: pilot, ...choice }, (message) => openLobby(pilot, message))
}

export function openLobby(name, message = '') {
  pilot = name
  status.textContent = message
  lobby.hidden = false
  shown = ''
  refresh()
}

const create = () => enter({ create: title.value.trim() || `${pilot}'s game` })
$('#create-game').onclick = create
title.onkeydown = (e) => e.key === 'Enter' && create()
