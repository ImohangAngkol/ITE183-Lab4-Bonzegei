// Joins a match and receives its updates.
import { announce, stopAnnouncer } from '../announcer.js'
import { $ } from '../dom.js'
import { buildWorld } from '../render/world.js'
import { emptySnapshot, flight, session } from '../state.js'
import { clearSprites, updateHud } from '../ui/hud.js'
import { voiceChat } from '../voice/voice-chat.js'
import { record, resetSamples } from './interpolate.js'
import { resetControlSender, startControlSender } from './control-sender.js'

let source

export function joinMatch(params, onExit) {
  // Online matches use a WebSocket (see online.js); LAN matches use Server-Sent Events.
  source =
    window.onlineMatch?.open(params) ?? new EventSource('/join?' + new URLSearchParams(params))
  voiceChat.attach(source)

  source.addEventListener('ready', (e) => {
    const data = JSON.parse(e.data)
    session.key = data.key
    session.id = data.id
    voiceChat.connect(data.key, data.id)
    buildWorld(data.bases, data.rocks)
    clearSprites()
    resetSamples()
    flight.predicted = null
    session.snapshot = emptySnapshot()
    stopAnnouncer()
    resetControlSender()
  })
  // Back to the lobby when the game refuses us or the connection drops.
  const exit = (message) => {
    source.close()
    voiceChat.disconnect()
    stopAnnouncer()
    session.key = null
    session.snapshot = emptySnapshot()
    clearSprites()
    $('#health').hidden = $('#mic').hidden = true
    document.exitPointerLock()
    onExit(message)
  }
  source.addEventListener('rejected', (e) => exit(JSON.parse(e.data)))
  source.onerror = () => exit('Connection lost.')
  source.onmessage = (e) => {
    const before = session.snapshot
    session.snapshot = JSON.parse(e.data)
    announce(before, session.snapshot, session.id)
    record(session.snapshot)
    updateHud()
  }
}

export const initControlSender = () => startControlSender(() => source)
