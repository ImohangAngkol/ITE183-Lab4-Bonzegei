// Online server: the same match over WebSockets. Started by host-online.js.
import { randomBytes } from 'node:crypto'
import http from 'node:http'
import { WebSocketServer } from 'ws'
import { BASES, TICK_MS, WORLD_DEPTH, WORLD_WIDTH } from '../public/js/shared/constants.js'
import { rocks } from './game/arena.js'
import { createLobby } from './lobby.js'
import { readPublicFile } from './static-files.js'
import { isChannelRequest } from './voice-rooms.js'

const PORT = 8190
const JOIN_TIMEOUT_MS = 8000
const HEARTBEAT_MS = 15000
const MAX_MESSAGES_PER_SECOND = 130
const MAX_BUFFERED_BYTES = 65536
// The WebSocket client script is added to the page only for online matches.
const MAIN_SCRIPT = '<script type="module" src="js/main.js">'
const ONLINE_SCRIPT = '<script type="module" src="js/net/online.js"></script>'

const invite = randomBytes(18).toString('base64url')
const lobby = createLobby()

const server = http.createServer((req, res) => {
  if (req.url === '/games') {
    if (req.headers['x-invite'] !== invite) return res.writeHead(403).end()
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
    return res.end(JSON.stringify(lobby.list()))
  }
  const file = readPublicFile(req.url)
  if (!file) return res.writeHead(404).end()
  res.writeHead(200, {
    'Content-Type': file.type,
    // Models, sounds and the sky are large and never change during a session.
    'Cache-Control': req.url.startsWith('/assets/') ? 'max-age=86400' : 'no-store',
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
  perMessageDeflate: { zlibDeflateOptions: { level: 1 }, threshold: 256 }, // compress updates
})

function send(socket, type, data) {
  if (socket.readyState === socket.OPEN) socket.send(JSON.stringify({ type, data }))
}

// The first message must carry the invite code and a pilot name.
function join(socket, message, now) {
  if (message.invite !== invite || typeof message.name !== 'string') return socket.close(4003)
  clearTimeout(socket.joinTimeout)
  const problem = lobby.enter(socket, message, now)
  if (problem) {
    send(socket, 'rejected', problem)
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
    socket.game.match.input(socket.pilot, new URLSearchParams(message.move), now)
  } else if (message.kind) {
    socket.game.voice.relay(socket, message)
  } else if (isChannelRequest(message)) {
    socket.game.voice.switchChannel(socket, message)
    socket.game.voice.sendRosters()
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
    lobby.leave(socket, Date.now())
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
  lobby.tick(Date.now(), (socket, data) => {
    if (socket.readyState === socket.OPEN && socket.bufferedAmount < MAX_BUFFERED_BYTES) {
      socket.send(`{"type":"message","data":${data}}`)
    }
  })
}, TICK_MS)

server.listen(PORT, '127.0.0.1', () => console.log('Invite suffix: #' + invite))
