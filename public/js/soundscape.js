// Looping title and match music, and the rumble of your ship moving.
import { getAudio, onUnlock, output } from './audio.js'
import { BOOST_THRESHOLD } from './shared/constants.js'
import { flight, self, session } from './state.js'

const FULL_SPEED = 45 // cruising speed as predicted by the browser
// Seconds of each file to use, skipping its silence and fades, and how long the loop overlaps.
const TRACKS = {
  title: { path: 'assets/audio/title.mp3', start: 0, end: 232, overlap: 6 },
  ambient: { path: 'assets/audio/ambient.mp3', start: 2, end: 86, overlap: 5 },
  rumble: { path: 'assets/audio/rumble.mp3', start: 1.2, end: 29, overlap: 2 },
}

let engine // { gain, source } once the rumble is playing
let music // { title, match } volume controls, once audio is allowed
let inMatch // which of the two is currently turned up

// Copies the usable part of a clip, blending its end into its start so it repeats without a gap.
function seamless(context, clip, { start, end, overlap }) {
  const rate = clip.sampleRate
  const first = Math.floor(start * rate)
  const fade = Math.floor(overlap * rate)
  const length = Math.floor((Math.min(end, clip.duration) - start) * rate) - fade
  const loop = context.createBuffer(clip.numberOfChannels, length, rate)
  for (let channel = 0; channel < clip.numberOfChannels; channel++) {
    const from = clip.getChannelData(channel)
    const to = loop.getChannelData(channel)
    to.set(from.subarray(first, first + length))
    for (let i = 0; i < fade; i++) {
      const angle = (i / fade) * (Math.PI / 2)
      to[i] = to[i] * Math.sin(angle) + from[first + length + i] * Math.cos(angle)
    }
  }
  return loop
}

async function startLoop(context, track, destination) {
  const response = await fetch(track.path)
  if (!response.ok) throw Error('HTTP ' + response.status)
  const clip = await context.decodeAudioData(await response.arrayBuffer())
  const source = context.createBufferSource()
  source.buffer = seamless(context, clip, track)
  source.loop = true
  source.connect(destination)
  source.start()
  return source
}

onUnlock(() => {
  const context = getAudio()
  const report = (error) => console.error('Could not play sound', error)

  // Both tracks loop all the time; updateMusic decides which one is heard.
  const silentBus = () => {
    const bus = context.createGain()
    bus.gain.value = 0
    bus.connect(output('music'))
    return bus
  }
  music = { title: silentBus(), match: silentBus() }
  startLoop(context, TRACKS.title, music.title).catch(report)
  startLoop(context, TRACKS.ambient, music.match).catch(report)

  const gain = context.createGain()
  gain.gain.value = 0
  gain.connect(output('movement'))
  startLoop(context, TRACKS.rumble, gain)
    .then((source) => (engine = { gain, source }))
    .catch(report)

  // Frames stop in a hidden tab, so silence the engine there.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) gain.gain.setTargetAtTime(0, context.currentTime, 0.1)
  })
})

/** Called every frame: crossfades between the menu music and the match music. */
export function updateMusic() {
  if (!music || inMatch === Boolean(session.key)) return
  inMatch = Boolean(session.key)
  const now = getAudio().currentTime
  music.title.gain.setTargetAtTime(inMatch ? 0 : 1, now, 0.8)
  music.match.gain.setTargetAtTime(inMatch ? 1 : 0, now, 0.8)
}

/** Called every frame: the rumble grows louder and higher the faster you fly. */
export function updateEngineSound() {
  if (!engine) return
  const me = self()
  const flying = session.key && me?.hp
  const speed = flying ? (flight.predicted?.speed || 0) / FULL_SPEED : 0
  const boosting = flying && me.cooldown > BOOST_THRESHOLD
  const now = getAudio().currentTime
  engine.gain.gain.setTargetAtTime(Math.min(1, speed) * (boosting ? 1 : 0.7), now, 0.15)
  engine.source.playbackRate.setTargetAtTime(0.9 + Math.min(1.5, speed) * 0.2, now, 0.2)
}
