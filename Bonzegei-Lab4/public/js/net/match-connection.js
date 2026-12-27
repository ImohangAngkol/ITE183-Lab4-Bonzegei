// Joins a match and receives its updates.
import { showNotice } from '../dom.js'
import { buildWorld } from '../render/world.js'
import { emptySnapshot, session } from '../state.js'
import { clearSprites, updateHud } from '../ui/hud.js'
import { voiceChat } from '../voice/voice-chat.js'
import { resetControlSender, startControlSender } from './control-sender.js'

let source

export function joinMatch(name) {
  // Online matches use a WebSocket (see online.js); LAN matches use Server-Sent Events.
  source =
    window.onlineMatch?.open(name) ?? new EventSource('/join?name=' + encodeURIComponent(name))
  voiceChat.attach(source)

  source.addEventListener('ready', (e) => {
    const data = JSON.parse(e.data)
    session.key = data.key
    session.id = data.id
    voiceChat.connect(data.key, data.id)
    buildWorld(data.bases, data.rocks)
    clearSprites()
    session.snapshot = emptySnapshot()
    resetControlSender()
  })
  source.addEventListener('full', () => {
    source.close()
    showNotice('Arena full. Reload when a spot opens.')
  })
  source.onerror = () => {
    voiceChat.disconnect()
    session.key = null
    showNotice('Reconnecting...')
  }
  source.onmessage = (e) => {
    session.snapshot = JSON.parse(e.data)
    updateHud()
  }
}

export const initControlSender = () => startControlSender(() => source)
