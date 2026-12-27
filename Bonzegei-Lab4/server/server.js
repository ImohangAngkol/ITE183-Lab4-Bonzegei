// LAN server: serves the game and streams match state (port 8183).
const http = require('node:http')
const { readFileSync } = require('node:fs')
const { randomUUID } = require('node:crypto')
const { Match, bases, rocks, W, H } = require('./match')
const game = new Match(),
  clients = new Map()
const voice = require('./signaling')(clients)
const files = {
  '/voice.js': 'voice.js',
  '/': 'index.html',
  '/styles.css': 'styles.css',
  '/three.min.js': 'three.min.js',
  '/skybox.jpg': 'skybox.jpg',
  '/game.js': 'game.js',
}
const port = Number(process.env.PORT) || 8183
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost')
  const path = url.pathname
  res.setHeader('Cache-Control', 'no-store')
  if (Object.hasOwn(files, path)) {
    res.setHeader(
      'Content-Type',
      path === '/'
        ? 'text/html; charset=utf-8'
        : path.endsWith('.jpg')
          ? 'image/jpeg'
          : path.endsWith('.css')
            ? 'text/css'
            : 'text/javascript',
    )
    return res.end(readFileSync(__dirname + '/../public/' + files[path]))
  }
  if (path === '/join') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream' })
    const p = game.add(url.searchParams.get('name'), Date.now())
    if (!p) return res.end('event: full\ndata: full\n\n')
    const key = randomUUID()
    clients.set(key, { p, res })
    res.write(
      'event: ready\ndata: ' + JSON.stringify({ key, id: p.id, bases, rocks, W, H }) + '\n\n',
    )
    res.on('close', () => {
      clients.delete(key)
      voice.roster()
      game.remove(p, Date.now())
    })
    return
  }
  if (path === '/voice' && req.method === 'POST') return voice.handle(req, res)
  if (path === '/move' && req.method === 'POST') {
    const client = clients.get(req.headers['x-player'])
    if (client) game.input(client.p, url.searchParams, Date.now())
    return res.writeHead(client ? 204 : 403).end()
  }
  res.writeHead(404).end()
})
server.listen(port, process.env.GAME_HOST || '0.0.0.0', () => {
  console.log('Open http://localhost:' + server.address().port)
  for (const a of Object.values(require('node:os').networkInterfaces()).flat())
    if (a.family === 'IPv4' && !a.internal)
      console.log('LAN http://' + a.address + ':' + server.address().port)
})
setInterval(() => {
  if (!clients.size) return
  const now = Date.now()
  game.tick(now)
  const frame = 'data: ' + JSON.stringify(game.frame(now)) + '\n\n'
  for (const { res } of clients.values()) if (!res.writableNeedDrain) res.write(frame)
}, 1000 / 30)
