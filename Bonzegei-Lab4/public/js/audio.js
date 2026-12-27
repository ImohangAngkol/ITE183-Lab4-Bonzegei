// Synthesised sound effects.

let audio

/** Browsers only allow audio after a click or key press. */
export function unlockAudio() {
  audio ??= new AudioContext()
}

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
  tone.connect(gain).connect(audio.destination)
  tone.start(now)
  tone.stop(now + seconds)
}

export const sounds = {
  damaged: () => sweep(160, 40, 0.3, 'sawtooth'),
  hit: () => sweep(1400, 900, 0.08, 'square'),
  boost: () => sweep(90, 500, 0.45, 'sawtooth'),
  roll: () => sweep(300, 900, 0.35, 'triangle'),
  shot: () => sweep(880, 180, 0.12, 'sawtooth'),
}
