// Browser voice chat: microphone, channel selection and push-to-talk.
import { $ } from '../dom.js'
import { TEAM_COLORS } from '../shared/constants.js'
import { sprites } from '../state.js'
import { audienceIcons, micIcons } from './icons.js'
import { createPeerMesh } from './peer-mesh.js'
import { showSpeakers } from './speaker-list.js'
import { createSpeechMeter } from './speech-meter.js'

const SPEAKER_REFRESH_MS = 100
const PEEK_MS = 3000 // how long the mic pill stays after V or B
const MODE_STORAGE_KEY = 'voiceMode'

const supported =
  window.isSecureContext && navigator.mediaDevices?.getUserMedia && window.RTCPeerConnection

const button = $('#mic')

let key // player key while connected
let id
let stream // microphone
let context // AudioContext used for speech detection
let localMeter
let sessionId // voice session assigned by the server
let channel = 'team'
let generation = 0 // increases on every join or stop, to discard stale replies
let active = false // microphone is transmitting
let waiting = false // joining a channel
let problem = ''
let talking = false // the player wants to talk
// "hold": talk while V is down. "toggle": V switches the mic on and off.
let talkMode = 'hold'
try {
  talkMode = localStorage.getItem(MODE_STORAGE_KEY) || 'hold'
} catch {}

let peeking = false
let peekTimer

// Shows the mic pill for a moment.
function peek() {
  peeking = true
  clearTimeout(peekTimer)
  peekTimer = setTimeout(() => {
    peeking = false
    refresh()
  }, PEEK_MS)
  refresh()
}

const mesh = createPeerMesh({
  local: () => ({ id, sessionId, stream, context }),
  send: post,
  onStateChange: refresh,
  onFailure: () => (problem = 'Voice link failed. Switch mic off and on.'),
})

function refresh() {
  const label = channel === 'team' ? 'Team' : 'All'
  button.innerHTML =
    micIcons[active ? 'on' : 'off'] + audienceIcons[channel] + `<span>${label}</span>`
  button.dataset.channel = channel
  button.classList.toggle('live', active)
  // Never hidden while the mic is open.
  button.classList.toggle('shown', peeking || active)
  const team = sprites.get(id)?.team
  button.style.setProperty('--team', TEAM_COLORS[team ? 1 : 0])
  button.title = !supported
    ? 'For voice, use localhost on the host or Join-Voice.cmd on a guest laptop.'
    : problem || `Mic ${active ? 'on' : 'off'} · ${channel} (V talk, B channel)`
}

// Opens or closes the microphone to match the current state.
function transmit() {
  active = Boolean(
    talking && stream && sessionId && !waiting && document.visibilityState === 'visible',
  )
  if (stream) stream.getAudioTracks()[0].enabled = active
  refresh()
}

function talk(on) {
  talking = on
  if (on && !supported) problem = 'Voice needs localhost or Join-Voice.cmd.'
  if (on && !stream && !waiting && key && supported) join()
  transmit()
}

function updateSpeakers() {
  const speaking = []
  const mine = sprites.get(id)
  if (stream && mine) {
    if (active && localMeter.speaking()) speaking.push(mine)
    for (const peer of mesh.values()) {
      if (peer.meter?.speaking() && sprites.get(peer.id)) speaking.push(sprites.get(peer.id))
    }
  }
  showSpeakers(speaking, channel, problem)
}

async function post(message) {
  if (window.onlineMatch) return window.onlineMatch.signal(message)
  const res = await fetch('/voice', {
    method: 'POST',
    headers: { 'x-player': key },
    body: JSON.stringify(message),
  })
  if (!res.ok) throw Error('Voice request failed')
}

// Releases the microphone and closes every connection.
function stop() {
  generation++
  sessionId = null
  waiting = false
  active = false
  mesh.clear()
  stream?.getTracks().forEach((track) => track.stop())
  stream = null
  localMeter?.close()
  localMeter = null
  context?.close()
  context = null
  refresh()
}

function leave() {
  const notify = key && stream
  stop()
  return notify ? post({ channel: 'off' }).catch(() => {}) : Promise.resolve()
}

async function join() {
  const request = ++generation
  waiting = true
  problem = ''
  refresh()
  try {
    context = new AudioContext()
    context.resume().catch(() => {})
    const media = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true },
      video: false,
    })
    if (request !== generation) {
      media.getTracks().forEach((track) => track.stop())
      return
    }
    stream = media
    const track = media.getAudioTracks()[0]
    track.enabled = false
    track.onended = leave
    localMeter = createSpeechMeter(context, media)
    await post({ channel, request })
  } catch (error) {
    if (request !== generation) return
    leave()
    problem =
      error.name === 'NotAllowedError'
        ? 'Mic permission denied. Allow access to use voice.'
        : 'Voice unavailable. Check your microphone and server.'
    refresh()
  }
}

async function switchChannel() {
  if (!key || waiting) return
  const joined = Boolean(stream)
  await leave()
  channel = channel === 'team' ? 'all' : 'team'
  if (joined) await join()
  else refresh()
}

function resume() {
  context?.resume()
  mesh.resume()
}

function listenForControls() {
  button.onclick = () => {
    button.blur()
    talk(!talking)
  }
  window.addEventListener('pointerdown', resume)
  window.addEventListener('keydown', (e) => {
    resume()
    if (!key || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
    if (e.code === 'KeyV' || e.code === 'KeyB') peek()
    if (e.code === 'KeyV') talk(talkMode === 'hold' || !talking)
    if (e.code === 'KeyB') switchChannel()
  })
  window.addEventListener('keyup', (e) => {
    if (e.code === 'KeyV' && talkMode === 'hold') talk(false)
  })
  window.addEventListener('blur', () => {
    if (talkMode === 'hold') talk(false)
  })
  document.addEventListener('visibilitychange', transmit)
  window.addEventListener('pagehide', leave)
}

listenForControls()
setInterval(updateSpeakers, SPEAKER_REFRESH_MS)

export const voiceChat = {
  get mode() {
    return talkMode
  },
  setMode(next) {
    talkMode = next
    talk(false)
    try {
      localStorage.setItem(MODE_STORAGE_KEY, next)
    } catch {}
  },
  /** Listens for voice events on the match connection. */
  attach(source) {
    source.addEventListener('roster', (e) => {
      const data = JSON.parse(e.data)
      if (!stream || data.request !== generation) return
      sessionId = data.session
      waiting = false
      mesh.sync(data.peers)
      transmit()
    })
    source.addEventListener('signal', (e) => {
      const message = JSON.parse(e.data)
      if (message.to === sessionId) mesh.receive(message)
    })
  },
  connect(playerKey, playerId) {
    key = playerKey
    id = playerId
    button.hidden = false
    refresh()
  },
  disconnect() {
    key = null
    talking = false
    stop()
  },
}
