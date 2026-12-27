// Browser entry point.
import { initInput } from './input.js'
import { $ } from './dom.js'
import { initControlSender } from './net/match-connection.js'
import { startRendering } from './render/loop.js'
import { buildWorld } from './render/world.js'
import { openLobby } from './ui/lobby.js'
import { initMenu } from './ui/menu.js'

const form = $('form')

buildWorld()
initInput()
initMenu()
initControlSender()
startRendering()

form.onsubmit = (e) => {
  e.preventDefault()
  form.hidden = true
  openLobby($('input').value.trim())
}
