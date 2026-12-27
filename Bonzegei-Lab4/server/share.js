// Online server: WebSocket version of the match, used by host-online.js.
const http = require('node:http')
const { readFileSync } = require('node:fs')
const { randomUUID, randomBytes } = require('node:crypto')
const { WebSocketServer } = require('ws')
const { Match, bases, rocks, W, H } = require('./match')
const invite = randomBytes(18).toString('base64url')
const game = new Match()
const files = {
  '/': 'index.html',
  '/voice.js': 'voice.js',
  '/styles.css': 'styles.css',
  '/three.min.js': 'three.min.js',
  '/skybox.jpg': 'skybox.jpg',
  '/game.js': 'game.js',
  '/online.js': 'online.js',
}
const server = http.createServer((req, res) => {
  if (!Object.hasOwn(files, req.url)) return res.writeHead(404).end()
  res.writeHead(200, {
    'Content-Type':
      req.url === '/'
        ? 'text/html; charset=utf-8'
        : req.url.endsWith('.jpg')
          ? 'image/jpeg'
          : req.url.endsWith('.css')
            ? 'text/css'
            : 'text/javascript',
    'Cache-Control': 'no-store',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Permissions-Policy': 'microphone=(self), camera=()',
  })
  const page = readFileSync(
    __dirname + '/../public/' + files[req.url],
    req.url.endsWith('.jpg') ? null : 'utf8', // images must stay binary
  )
  res.end(
    req.url === '/'
      ? page.replace(
          '<script src="voice.js">',
          '<script src="online.js"></script><script src="voice.js">',
        )
      : page,
  )
})
const hub = new WebSocketServer({
  server,
  path: '/play',
  maxPayload: 16384,
  perMessageDeflate: false,
})
function send(s, type, data) {
  if (s.readyState === 1) s.send(JSON.stringify({ type, data }))
}
function roster() {
  for (const s of hub.clients) {
    if (!s.room) continue
    const peers = []
    for (const other of hub.clients)
      if (other !== s && s.room === other.room)
        peers.push({ id: other.p.id, name: other.p.name, session: other.session })
    send(s, 'roster', { peers, request: s.request, session: s.session })
  }
}
hub.on('connection', (s) => {
  const timeout = setTimeout(() => s.terminate(), 8000)
  let since = Date.now(),
    packets = 0
  s.alive = true
  s.on('pong', () => (s.alive = true))
  s.on('error', () => s.terminate())
  s.on('message', (data, binary) => {
    const now = Date.now()
    if (now - since >= 1000) {
      since = now
      packets = 0
    }
    if (++packets > 130) return s.close(1008)
    if (binary) return s.close(1003)
    let m
    try {
      m = JSON.parse(data)
    } catch {
      return s.close(1008)
    }
    if (!m || typeof m !== 'object') return s.close(1008)
    if (!s.p) {
      if (m.invite !== invite || typeof m.name !== 'string') return s.close(4003)
      clearTimeout(timeout)
      s.p = game.add(m.name, now)
      if (!s.p) {
        send(s, 'full', {})
        return s.close(4004)
      }
      send(s, 'ready', { id: s.p.id, key: 'socket', bases, rocks, W, H })
    } else if (typeof m.move === 'string') {
      game.input(s.p, new URLSearchParams(m.move), now)
    } else if (['offer', 'answer', 'candidate'].includes(m.kind)) {
      const other = [...hub.clients].find((peer) => peer.session === m.to)
      if (!s.room || m.from !== s.session || !other || other === s || other.room !== s.room) return
      send(other, 'signal', { from: s.session, to: other.session, kind: m.kind, value: m.value })
    } else if (['all', 'team', 'off'].includes(m.channel)) {
      s.session = randomUUID()
      s.request = Number(m.request)
      s.room = m.channel === 'team' ? 'team' + s.p.team : m.channel === 'all' ? 'all' : null
      roster()
    }
  })
  s.on('close', () => {
    clearTimeout(timeout)
    if (s.p) {
      game.remove(s.p, Date.now())
      roster()
    }
  })
})
setInterval(() => {
  for (const s of hub.clients) {
    if (!s.alive) s.terminate()
    else {
      s.alive = false
      s.ping()
    }
  }
}, 15000)
setInterval(() => {
  if (!game.players.size) return
  const now = Date.now()
  game.tick(now)
  const frame = JSON.stringify({ type: 'message', data: game.frame(now) })
  for (const s of hub.clients)
    if (s.p && s.readyState === 1 && s.bufferedAmount < 65536) s.send(frame)
}, 1000 / 30)
server.listen(8190, '127.0.0.1', () => console.log('Invite suffix: #' + invite))
