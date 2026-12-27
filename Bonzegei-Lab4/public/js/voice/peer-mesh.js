// One WebRTC audio connection to each other member of the voice channel.
import { createSpeechMeter } from './speech-meter.js'

// Browsers may block audio until the player clicks or presses a key.
const play = (peer) => peer.audio.play().catch(() => {})

/**
 * local() returns { id, sessionId, stream, context } for this player.
 * send(message) delivers a signaling message through the game server.
 */
export function createPeerMesh({ local, send, onStateChange, onFailure }) {
  const peers = new Map() // voice session ID -> peer

  function signal(peer, kind, value) {
    if (peers.get(peer.session) !== peer) return
    return send({ kind, value, from: local().sessionId, to: peer.session })
  }

  function failed(peer) {
    if (peers.has(peer.session)) onFailure()
  }

  // Runs signaling steps for one peer strictly in order.
  function enqueue(peer, step) {
    peer.chain = peer.chain.then(step).catch(() => failed(peer))
  }

  function remove(peer) {
    peers.delete(peer.session)
    peer.pc.close()
    peer.audio.pause()
    peer.audio.srcObject = null
    peer.meter?.close()
  }

  function add(info) {
    const { id, stream } = local()
    const pc = new RTCPeerConnection({
      iceServers: window.onlineMatch ? [{ urls: 'stun:stun.cloudflare.com:3478' }] : [],
    })
    const peer = { ...info, pc, audio: new Audio(), queue: [], chain: Promise.resolve() }
    peers.set(peer.session, peer)
    pc.onconnectionstatechange = onStateChange
    pc.ontrack = (e) => {
      if (!peers.has(peer.session)) return
      peer.audio.srcObject = new MediaStream([e.track])
      peer.meter = createSpeechMeter(local().context, peer.audio.srcObject)
      play(peer)
    }
    pc.onicecandidate = (e) => {
      if (e.candidate) signal(peer, 'candidate', e.candidate)?.catch(() => failed(peer))
    }
    pc.addTrack(stream.getAudioTracks()[0], stream)
    // Only the lower pilot ID starts negotiation.
    if (id < peer.id) {
      enqueue(peer, async () => {
        await pc.setLocalDescription(await pc.createOffer())
        await signal(peer, 'offer', pc.localDescription.sdp)
      })
    }
  }

  async function apply(peer, { kind, value }) {
    const { pc } = peer
    if (kind === 'candidate') {
      if (pc.remoteDescription) await pc.addIceCandidate(value)
      else peer.queue.push(value) // arrived before the offer or answer
      return
    }
    await pc.setRemoteDescription({ type: kind, sdp: value })
    for (const candidate of peer.queue) await pc.addIceCandidate(candidate)
    peer.queue = []
    if (kind === 'offer') {
      await pc.setLocalDescription(await pc.createAnswer())
      await signal(peer, 'answer', pc.localDescription.sdp)
    }
  }

  return {
    values: () => peers.values(),
    /** Connects to new members and drops those who left. */
    sync(roster) {
      for (const peer of peers.values()) {
        if (!roster.some((other) => other.session === peer.session)) remove(peer)
      }
      for (const info of roster) if (!peers.has(info.session)) add(info)
    },
    receive(message) {
      const peer = peers.get(message.from)
      if (peer) enqueue(peer, () => apply(peer, message))
    },
    resume() {
      for (const peer of peers.values()) play(peer)
    },
    clear() {
      for (const peer of peers.values()) remove(peer)
    },
  }
}
