// LAN server: serves the game and streams match state over Server-Sent Events.
import { randomUUID } from 'node:crypto'
import http from 'node:http'
import { networkInterfaces } from 'node:os'
import { BASES, TICK_MS, WORLD_DEPTH, WORLD_WIDTH } from '../public/js/shared/constants.js'
import { rocks } from './game/arena.js'
import { createLobby } from './lobby.js'
import { readPublicFile } from './static-files.js'
import { isChannelRequest } from './voice-rooms.js'

const PORT = Number(process.env.PORT) || 8183
const HOST = process.env.GAME_HOST || '0.0.0.0'
const MAX_VOICE_BODY = 32768

const lobby = createLobby()
const clients = new Map() // key -> client

const sseEvent = (type, data) => `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`

// Opens the event stream that carries this player's match state.
function handleJoin(res, url) {
  res.writeHead(200, { 'Content-Type': 'text/event-stream' })
  const client = { res, sendEvent: (type, data) => res.write(sseEvent(type, data)) }
  const problem = lobby.enter(client, Object.fromEntries(url.searchParams), Date.now())
  if (problem) return res.end(sseEvent('rejected', problem))

  const key = randomUUID()
  clients.set(key, client)
  client.sendEvent('ready', {
    key,
    id: client.pilot.id,
    bases: BASES,
    rocks,
    W: WORLD_WIDTH,
    H: WORLD_DEPTH,
  })
  res.on('close', () => {
    clients.delete(key)
    lobby.leave(client, Date.now())
  })
}

function handleMove(req, res, url) {
  const client = clients.get(req.headers['x-player'])
  if (client) client.game.match.input(client.pilot, url.searchParams, Date.now())
  res.writeHead(client ? 204 : 403).end()
}

async function handleVoice(req, res) {
  const key = req.headers['x-player']
  const client = clients.get(key)
  if (!client) return res.writeHead(403).end()
  try {
    let size = 0
    let body = ''
    for await (const chunk of req) {
      size += chunk.length
      if (size > MAX_VOICE_BODY) return res.writeHead(413).end()
      body += chunk
    }
    if (!clients.has(key)) return res.writeHead(403).end() // left while sending
    const message = JSON.parse(body)
    const { voice } = client.game
    if (!isChannelRequest(message)) return res.writeHead(voice.relay(client, message)).end()

    const session = voice.switchChannel(client, message)
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ session }))
    voice.sendRosters()
  } catch {
    res.writeHead(400).end()
  }
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost')
  const path = url.pathname
  res.setHeader('Cache-Control', 'no-store')

  const file = readPublicFile(path)
  if (file) return res.setHeader('Content-Type', file.type).end(file.body)
  if (path === '/games') {
    return res.setHeader('Content-Type', 'application/json').end(JSON.stringify(lobby.list()))
  }
  if (path === '/join') return handleJoin(res, url)
  if (path === '/voice' && req.method === 'POST') return handleVoice(req, res)
  if (path === '/move' && req.method === 'POST') return handleMove(req, res, url)
  res.writeHead(404).end()
})

server.listen(PORT, HOST, () => {
  const { port } = server.address()
  console.log('Open http://localhost:' + port)
  for (const { family, internal, address } of Object.values(networkInterfaces()).flat()) {
    if (family === 'IPv4' && !internal) console.log(`LAN http://${address}:${port}`)
  }
})

setInterval(() => {
  lobby.tick(Date.now(), ({ res }, frame) => {
    if (!res.writableNeedDrain) res.write(`data: ${frame}\n\n`)
  })
}, TICK_MS)
