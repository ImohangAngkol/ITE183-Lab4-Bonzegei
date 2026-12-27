// Volume settings and synthesised sound effects.

// Loudness of each channel with its slider at 100%.
const CHANNELS = { music: 0.35, movement: 0.6, effects: 1 }
const DEFAULTS = { music: 50, movement: 50, effects: 100 } // slider positions, in percent
const STORAGE_KEY = 'volumes'

const volumes = { ...DEFAULTS }
try {
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY))
  for (const name in volumes) {
    if (Number.isFinite(saved?.[name])) volumes[name] = Math.max(0, Math.min(100, saved[name]))
  }
} catch {}

let audio
const buses = {} // channel name -> gain node
const waiting = [] // run once audio is allowed

const level = (name) => (volumes[name] / 100) * CHANNELS[name]

export const getAudio = () => audio
export const output = (name) => buses[name]
export const onUnlock = (start) => waiting.push(start)
export const getVolume = (name) => volumes[name]

export function setVolume(name, percent) {
  volumes[name] = percent
  buses[name]?.gain.setTargetAtTime(level(name), audio.currentTime, 0.05)
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(volumes))
  } catch {}
}

/** Browsers only allow audio after a click or key press. */
export function unlockAudio() {
  if (audio) return void audio.resume()
  audio = new AudioContext()
  for (const name in CHANNELS) {
    buses[name] = audio.createGain()
    buses[name].gain.value = level(name)
    buses[name].connect(audio.destination)
  }
  for (const start of waiting) start()
}

window.addEventListener('pointerdown', unlockAudio)
window.addEventListener('keydown', (e) => e.key !== 'Escape' && unlockAudio())

function sweep(from, to, seconds, type) {
  if (!audio) return
  const now = audio.currentTime
  const tone = audio.createOscillator()
  const gain = audio.createGain()
  tone.type = type
  tone.frequency.setValueAtTime(from, now)
  tone.frequency.exponentialRampToValueAtTime(to, now + seconds)
  gain.gain.setValueAtTime(0.06, now)
  gain.gain.exponentialRampToValueAtTime(0.001, now + seconds)
  tone.connect(gain).connect(buses.effects)
  tone.start(now)
  tone.stop(now + seconds)
}

// A burst of noise that gets duller as it dies away, over a falling thump.
function explosion(loudness) {
  if (!audio || loudness <= 0) return
  const now = audio.currentTime
  const length = 1.4
  const buffer = audio.createBuffer(1, audio.sampleRate * length, audio.sampleRate)
  const samples = buffer.getChannelData(0)
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
  const noise = audio.createBufferSource()
  noise.buffer = buffer
  const filter = audio.createBiquadFilter()
  filter.frequency.setValueAtTime(2600, now)
  filter.frequency.exponentialRampToValueAtTime(80, now + length)
  const gain = audio.createGain()
  gain.gain.setValueAtTime(0.5 * loudness, now)
  gain.gain.exponentialRampToValueAtTime(0.001, now + length)
  noise.connect(filter).connect(gain).connect(buses.effects)
  noise.start(now)
  sweep(120, 25, 0.8, 'square')
}

export const sounds = {
  explode: explosion,
  damaged: () => sweep(160, 40, 0.3, 'sawtooth'),
  hit: () => sweep(1400, 900, 0.08, 'square'),
  boost: () => sweep(90, 500, 0.45, 'sawtooth'),
  roll: () => sweep(300, 900, 0.35, 'triangle'),
  warp: () => sweep(1600, 60, 1.3, 'sawtooth'),
  shot: () => sweep(880, 180, 0.12, 'sawtooth'),
}
