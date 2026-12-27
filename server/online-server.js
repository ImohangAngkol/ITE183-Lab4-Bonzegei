// Online server: the same match over WebSockets. Started by host-online.js.
import { randomBytes } from 'node:crypto'
import http from 'node:http'
import { WebSocketServer } from 'ws'
import { BASES, TICK_MS, WORLD_DEPTH, WORLD_WIDTH } from '../public/js/shared/constants.js'
import { rocks } from './game/arena.js'
import { Match } from './game/match.js'
import { readPublicFile } from './static-files.js'
import { createVoiceRooms, isChannelRequest } from './voice-rooms.js'

const PORT = 8190
const JOIN_TIMEOUT_MS = 8000
const HEARTBEAT_MS = 15000
const MAX_MESSAGES_PER_SECOND = 130
const MAX_BUFFERED_BYTES = 65536
// The WebSocket client script is added to the page only for online matches.
const MAIN_SCRIPT = '<script type="module" src="js/main.js">'
const ONLINE_SCRIPT = '<script type="module" src="js/net/online.js"></script>'

const invite = randomBytes(18).toString('base64url')
const game = new Match()

const server = http.createServer((req, res) => {
  const file = readPublicFile(req.url)
  if (!file) return res.writeHead(404).end()
  res.writeHead(200, {
    'Content-Type': file.type,
    'Cache-Control': 'no-store',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Permissions-Policy': 'microphone=(self), camera=()',
  })
  res.end(
    req.url === '/'
      ? file.body.toString().replace(MAIN_SCRIPT, ONLINE_SCRIPT + MAIN_SCRIPT)
      : file.body,
  )
})

const hub = new WebSocketServer({
  server,
  path: '/play',
  maxPayload: 16384,
  perMessageDeflate: false,
})

// Sockets that have joined the match.
const joined = () => [...hub.clients].filter((socket) => socket.pilot)
const voice = createVoiceRooms(joined)

function send(socket, type, data) {
  if (socket.readyState === socket.OPEN) socket.send(JSON.stringify({ type, data }))
}

// The first message must carry the invite code and a pilot name.
function join(socket, message, now) {
  if (message.invite !== invite || typeof message.name !== 'string') return socket.close(4003)
  clearTimeout(socket.joinTimeout)
  socket.pilot = game.add(message.name, now)
  if (!socket.pilot) {
    send(socket, 'full', {})
    return socket.close(4004)
  }
  send(socket, 'ready', {
    id: socket.pilot.id,
    key: 'socket',
    bases: BASES,
    rocks,
    W: WORLD_WIDTH,
    H: WORLD_DEPTH,
  })
}

function handleMessage(socket, message, now) {
  if (!socket.pilot) return join(socket, message, now)
  if (typeof message.move === 'string') {
    game.input(socket.pilot, new URLSearchParams(message.move), now)
  } else if (message.kind) {
    voice.relay(socket, message)
  } else if (isChannelRequest(message)) {
    voice.switchChannel(socket, message)
    voice.sendRosters()
  }
}

hub.on('connection', (socket) => {
  let windowStart = Date.now()
  let messageCount = 0
  socket.joinTimeout = setTimeout(() => socket.terminate(), JOIN_TIMEOUT_MS)
  socket.sendEvent = (type, data) => send(socket, type, data)
  socket.alive = true
  socket.on('pong', () => (socket.alive = true))
  socket.on('error', () => socket.terminate())

  socket.on('message', (data, binary) => {
    const now = Date.now()
    if (now - windowStart >= 1000) {
      windowStart = now
      messageCount = 0
    }
    if (++messageCount > MAX_MESSAGES_PER_SECOND) return socket.close(1008)
    if (binary) return socket.close(1003)
    let message
    try {
      message = JSON.parse(data)
    } catch {
      return socket.close(1008)
    }
    if (!message || typeof message !== 'object') return socket.close(1008)
    handleMessage(socket, message, now)
  })

  socket.on('close', () => {
    clearTimeout(socket.joinTimeout)
    if (socket.pilot) {
      game.remove(socket.pilot, Date.now())
      voice.sendRosters()
    }
  })
})

// Drop connections that stop answering pings.
setInterval(() => {
  for (const socket of hub.clients) {
    if (!socket.alive) {
      socket.terminate()
      continue
    }
    socket.alive = false
    socket.ping()
  }
}, HEARTBEAT_MS)

setInterval(() => {
  if (!game.players.size) return
  const now = Date.now()
  game.tick(now)
  const frame = JSON.stringify({ type: 'message', data: game.frame(now) })
  for (const socket of joined()) {
    if (socket.readyState === socket.OPEN && socket.bufferedAmount < MAX_BUFFERED_BYTES) {
      socket.send(frame)
    }
  }
}, TICK_MS)

server.listen(PORT, '127.0.0.1', () => console.log('Invite suffix: #' + invite))
