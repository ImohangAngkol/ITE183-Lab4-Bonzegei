// Browser voice chat over WebRTC.
const voiceChat = (() => {
  const el = (id) => document.getElementById(id)
  const mic = el('mic'),
    speakers = el('speakers')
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
    waiting = false,
    problem = ''
  const supported =
    window.isSecureContext && navigator.mediaDevices?.getUserMedia && window.RTCPeerConnection
  // Three states, three icons: off (slashed), team (mic with shield), all (mic with waves).
  const svg = (body) =>
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">' +
    body +
    '</svg>'
  const shape =
    '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>'
  const micIcons = { on: svg(shape), off: svg(shape + '<path d="M4 4l16 16"/>') }
  // Two different icons show who can hear you: people for the team, a globe for everyone.
  const audience = {
    team: svg(
      '<circle cx="9" cy="8" r="3.5"/><path d="M3 20a6 6 0 0 1 12 0M16 5a3.5 3.5 0 0 1 0 6.5M18 14.5a6 6 0 0 1 3 5.5"/>',
    ),
    all: svg('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3q8 9 0 18q-8-9 0-18"/>'),
  }
  // "hold": talk while V is down. "toggle": V switches the mic on and off.
  let talkMode = 'hold',
    talking = false
  try {
    talkMode = localStorage.getItem('voiceMode') || 'hold'
  } catch {}
  function refresh() {
    mic.innerHTML =
      micIcons[active ? 'on' : 'off'] +
      audience[channel] +
      '<span>' +
      (channel === 'team' ? 'Team' : 'All') +
      '</span>'
    mic.dataset.channel = channel
    mic.classList.toggle('live', active)
    const team = sprites?.get(id)?.team
    mic.style.setProperty('--team', team ? '#ff7697' : '#53f4e1')
    mic.title = !supported
      ? 'For voice, use localhost on the host or Join-Voice.cmd on a guest laptop.'
      : problem || 'Mic ' + (active ? 'on' : 'off') + ' · ' + channel + ' (V talk, B channel)'
  }
  function transmit() {
    active = Boolean(
      talking && stream && session && !waiting && document.visibilityState === 'visible',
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
    const talking = []
    const mine = sprites?.get(id)
    if (stream && mine) {
      if (active && localMeter.speaking()) talking.push(mine)
      for (const p of peers.values())
        if (p.meter?.speaking() && sprites.get(p.id)) talking.push(sprites.get(p.id))
    }
    speakers.replaceChildren(
      ...talking.map((pilot) => {
        const row = document.createElement('div')
        row.innerHTML = micIcons.on
        row.append(pilot.label.textContent)
        row.style.color = channel === 'all' ? '#ffa63d' : pilot.team ? '#ff7697' : '#53f4e1'
        return row
      }),
    )
    if (problem) speakers.append(problem)
  }, 100)
  function remove(p) {
    peers.delete(p.session)
    p.pc.close()
    p.audio.pause()
    p.audio.srcObject = null
    p.meter?.close()
  }
  function stop() {
    generation++
    session = null
    waiting = false
    active = false
    for (const p of peers.values()) remove(p)
    stream?.getTracks().forEach((t) => t.stop())
    stream = null
    localMeter?.close()
    localMeter = null
    context?.close()
    context = null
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
    return notify ? post({ channel: 'off' }).catch(() => {}) : Promise.resolve()
  }
  // Browsers may block audio until the player clicks or presses a key.
  function play(p) {
    p.audio.play().catch(() => {})
  }
  function resume() {
    context?.resume()
    for (const p of peers.values()) play(p)
  }
  window.addEventListener('pointerdown', resume)
  function send(p, kind, value) {
    if (peers.get(p.session) !== p) return
    return post({ kind, value, from: session, to: p.session })
  }
  function failed(p) {
    if (peers.has(p.session)) problem = 'Voice link failed. Switch mic off and on.'
  }
  function add(info) {
    const pc = new RTCPeerConnection({
      iceServers: window.onlineMatch ? [{ urls: 'stun:stun.cloudflare.com:3478' }] : [],
    })
    const p = {
      ...info,
      pc,
      audio: new Audio(),
      queue: [],
      chain: Promise.resolve(),
    }
    peers.set(p.session, p)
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
      transmit()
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
      problem =
        err.name === 'NotAllowedError'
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
  mic.onclick = () => {
    mic.blur()
    talk(!talking)
  }
  const modified = (e) => e.repeat || e.ctrlKey || e.metaKey || e.altKey
  window.addEventListener('keydown', (e) => {
    resume()
    if (!key || modified(e)) return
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
  return {
    openMatch: window.onlineMatch?.open,
    get mode() {
      return talkMode
    },
    setMode(next) {
      talkMode = next
      talk(false)
      try {
        localStorage.setItem('voiceMode', next)
      } catch {}
    },
    attach,
    connect(k, i, s) {
      key = k
      id = i
      sprites = s
      mic.hidden = false
      refresh()
    },
    disconnect() {
      key = null
      talking = false
      stop()
      muted.clear()
    },
  }
})()
