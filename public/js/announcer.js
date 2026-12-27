// Plays the announcer voice lines, one after another, on the effects channel.
import { getAudio, onUnlock, output } from './audio.js'
import { voiceLines } from './shared/voice-lines.js'

const NAMES = [
  'blue-taken',
  'red-taken',
  'blue-captured',
  'red-captured',
  'enemy-stolen',
  'enemy-captured',
]

const clips = {} // name -> decoded audio
const queue = []
let playing

function playNext() {
  if (playing) return
  const name = queue.shift()
  if (!name) return
  if (!clips[name]) return playNext() // not loaded, or this browser cannot decode it
  playing = getAudio().createBufferSource()
  playing.buffer = clips[name]
  playing.connect(output('effects'))
  playing.onended = () => {
    playing = undefined
    playNext()
  }
  playing.start()
}

/** Call with each new snapshot, along with the one before it. */
export function announce(before, after, id) {
  const team = after.players.find((p) => p.id === id)?.team
  const lines = voiceLines(before, after, team)
  if (!getAudio() || !lines.length) return
  queue.push(...lines)
  playNext()
}

/** Cuts off the current line and forgets the rest. */
export function stopAnnouncer() {
  queue.length = 0
  if (!playing) return
  playing.onended = null
  playing.stop()
  playing = undefined
}

onUnlock(() => {
  for (const name of NAMES) {
    fetch(`assets/audio/${name}.m4a`)
      .then((response) => {
        if (!response.ok) throw Error('HTTP ' + response.status)
        return response.arrayBuffer()
      })
      .then((data) => getAudio().decodeAudioData(data))
      .then((clip) => (clips[name] = clip))
      .catch((error) => console.error('Could not load voice line', name, error))
  }
})
