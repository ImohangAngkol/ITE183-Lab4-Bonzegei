// Detects whether an audio stream currently contains speech.
const THRESHOLD = 0.045
const HOLD_MS = 200

export function createSpeechMeter(context, media) {
  const input = context.createMediaStreamSource(media)
  const analyser = context.createAnalyser()
  analyser.fftSize = 512
  input.connect(analyser)
  const samples = new Float32Array(analyser.fftSize)
  let until = 0
  return {
    speaking() {
      analyser.getFloatTimeDomainData(samples)
      if (samples.some((v) => Math.abs(v) > THRESHOLD)) until = performance.now() + HOLD_MS
      return performance.now() < until
    },
    close() {
      input.disconnect()
      analyser.disconnect()
    },
  }
}
