// Browser voice chat over WebRTC.
const voiceChat = (() => {
  const el = (id) => document.getElementById(id)
  const mic = el('mic'),
    talk = el('talk'),
    status = el('voiceStatus')
  const team = el('teamVoice'),
    all = el('allVoice'),
    resume = el('resumeAudio')
  const peers = new Map(),
    muted = new Set()
  let key,
    id,
    sprites,
    stream,
    context,
    session,
    channel = 'team',
    generation = 0
  let localMeter,
    active = false,
    waiting = false
  const supported =
    window.isSecureContext && navigator.mediaDevices?.getUserMedia && window.RTCPeerConnection
  function refresh() {
    const label = channel === 'team' ? 'Team only' : 'All teams'
    const count = [...peers.values()].filter((p) => p.pc.connectionState === 'connected').length
    const failed = [...peers.values()].some((p) => p.pc.connectionState === 'failed')
    team.setAttribute('aria-pressed', channel === 'team')
    all.setAttribute('aria-pressed', channel === 'all')
    mic.disabled = !key || waiting || !supported
    team.disabled = all.disabled = waiting || !supported
    talk.hidden = !session
    mic.textContent = stream ? 'Leave voice' : 'Enable mic'
    status.textContent = !supported
      ? 'For voice, use localhost on the host or Join-Voice.cmd on a guest laptop.'
      : waiting
        ? 'Connecting…'
        : !stream
          ? 'Mic off · ' + label
          : (active ? 'Transmitting' : 'Muted') +
            ' · ' +
            label +
            ' · ' +
            count +
            '/' +
            peers.size +
            ' connected' +
            (failed ? ' · Connection failed. Rejoin voice.' : '')
  }
  function transmit(on) {
    active = Boolean(on && stream && session && !waiting && document.visibilityState === 'visible')
    if (stream) stream.getAudioTracks()[0].enabled = active
    talk.classList.toggle('live', active)
    talk.textContent = active ? 'Talking · ' + channel : 'Hold V to talk'
    refresh()
  }
  function meter(media) {
    const input = context.createMediaStreamSource(media),
      node = context.createAnalyser()
    node.fftSize = 512
    input.connect(node)
    const samples = new Float32Array(node.fftSize)
    let until = 0
    return {
      speaking() {
        node.getFloatTimeDomainData(samples)
        if (samples.some((v) => Math.abs(v) > 0.045)) until = performance.now() + 200
        return performance.now() < until
      },
      close() {
        input.disconnect()
        node.disconnect()
      },
    }
  }
  setInterval(() => {
    if (!stream) return
    sprites.get(id)?.label.classList.toggle('speaking', active && localMeter.speaking())
    for (const p of peers.values()) {
      const speaking = Boolean(p.meter?.speaking())
      sprites.get(p.id)?.label.classList.toggle('speaking', speaking)
      p.button.classList.toggle('speaking', speaking)
    }
  }, 100)
  function remove(p) {
    peers.delete(p.session)
    p.pc.close()
    p.audio.pause()
    p.audio.srcObject = null
    p.meter?.close()
    p.button.remove()
    sprites.get(p.id)?.label.classList.remove('speaking')
  }
  function stop() {
    generation++
    session = null
    waiting = false
    transmit(false)
    for (const p of peers.values()) remove(p)
    sprites?.get(id)?.label.classList.remove('speaking')
    stream?.getTracks().forEach((t) => t.stop())
    stream = null
    localMeter?.close()
    localMeter = null
    context?.close()
    context = null
    resume.hidden = true
    refresh()
  }
  async function post(body) {
    if (window.onlineMatch) return window.onlineMatch.signal(body)
    const res = await fetch('/voice', {
      method: 'POST',
      headers: { 'x-player': key },
      body: JSON.stringify(body),
    })
    if (!res.ok) throw Error('Voice request failed')
  }
  function leave() {
    const notify = key && stream
    stop()
    if (notify) post({ channel: 'off' }).catch(() => {})
  }
  function play(p) {
    p.audio.play().catch(() => {
      if (peers.has(p.session)) resume.hidden = false
    })
  }
  resume.onclick = () => {
    context?.resume()
    resume.hidden = true
    for (const p of peers.values()) play(p)
  }
  function send(p, kind, value) {
    if (peers.get(p.session) !== p) return
    return post({ kind, value, from: session, to: p.session })
  }
  function failed(p) {
    if (peers.has(p.session)) status.textContent = 'Voice link failed. Leave and rejoin voice.'
  }
  function add(info) {
    const pc = new RTCPeerConnection({
      iceServers: window.onlineMatch ? [{ urls: 'stun:stun.cloudflare.com:3478' }] : [],
    })
    const p = {
      ...info,
      pc,
      audio: new Audio(),
      button: document.createElement('button'),
      queue: [],
      chain: Promise.resolve(),
    }
    peers.set(p.session, p)
    const render = () => {
      p.audio.muted = muted.has(p.id)
      p.button.textContent = (p.audio.muted ? 'Unmute ' : 'Mute ') + p.name
    }
    p.button.onclick = () => {
      if (muted.has(p.id)) muted.delete(p.id)
      else muted.add(p.id)
      render()
    }
    render()
    el('listeners').append(p.button)
    pc.onconnectionstatechange = refresh
    pc.ontrack = (e) => {
      if (!peers.has(p.session)) return
      p.audio.srcObject = new MediaStream([e.track])
      p.meter = meter(p.audio.srcObject)
      play(p)
    }
    pc.onicecandidate = (e) => {
      if (e.candidate) send(p, 'candidate', e.candidate)?.catch(() => failed(p))
    }
    pc.addTrack(stream.getAudioTracks()[0], stream)
    // Only the lower pilot ID starts negotiation.
    if (id < p.id)
      p.chain = p.chain
        .then(async () => {
          await pc.setLocalDescription(await pc.createOffer())
          await send(p, 'offer', pc.localDescription.sdp)
        })
        .catch(() => failed(p))
  }
  function attach(source) {
    source.addEventListener('roster', (e) => {
      const data = JSON.parse(e.data)
      if (!stream || data.request !== generation) return
      session = data.session
      waiting = false
      for (const p of peers.values())
        if (!data.peers.some((o) => o.session === p.session)) remove(p)
      for (const info of data.peers) if (!peers.has(info.session)) add(info)
      refresh()
    })
    source.addEventListener('signal', (e) => {
      const msg = JSON.parse(e.data),
        p = peers.get(msg.from)
      if (msg.to !== session || !p) return
      p.chain = p.chain
        .then(async () => {
          const pc = p.pc
          if (msg.kind === 'candidate') {
            if (pc.remoteDescription) await pc.addIceCandidate(msg.value)
            else p.queue.push(msg.value)
            return
          }
          await pc.setRemoteDescription({ type: msg.kind, sdp: msg.value })
          for (const c of p.queue) await pc.addIceCandidate(c)
          p.queue = []
          if (msg.kind === 'offer') {
            await pc.setLocalDescription(await pc.createAnswer())
            await send(p, 'answer', pc.localDescription.sdp)
          }
        })
        .catch(() => failed(p))
    })
  }
  async function join() {
    const request = ++generation
    waiting = true
    refresh()
    try {
      context = new AudioContext()
      context.resume().catch(() => {})
      const media = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
        video: false,
      })
      if (request !== generation) {
        media.getTracks().forEach((t) => t.stop())
        return
      }
      stream = media
      const track = media.getAudioTracks()[0]
      track.enabled = false
      track.onended = leave
      localMeter = meter(media)
      await post({ channel, request })
    } catch (err) {
      if (request !== generation) return
      leave()
      status.textContent =
        err.name === 'NotAllowedError'
          ? 'Mic permission denied. Allow access to use voice.'
          : 'Voice unavailable. Check your microphone and server.'
    }
  }
  function select(next) {
    if (next === channel) return
    // Switching audiences requires a fresh opt-in.
    leave()
    channel = next
    refresh()
  }
  team.onclick = () => select('team')
  all.onclick = () => select('all')
  mic.onclick = () => (stream ? leave() : join())
  talk.onpointerdown = (e) => {
    talk.setPointerCapture(e.pointerId)
    transmit(true)
  }
  talk.onlostpointercapture = talk.onpointerup = talk.onpointercancel = () => transmit(false)
  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyV' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && session)
      transmit(true)
  })
  window.addEventListener('keyup', (e) => {
    if (e.code === 'KeyV') transmit(false)
  })
  window.addEventListener('blur', () => transmit(false))
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) transmit(false)
  })
  window.addEventListener('pagehide', leave)
  return {
    openMatch: window.onlineMatch?.open,
    attach,
    connect(k, i, s) {
      key = k
      id = i
      sprites = s
      el('voice').hidden = false
      refresh()
    },
    disconnect() {
      key = null
      stop()
      muted.clear()
    },
  }
})()
