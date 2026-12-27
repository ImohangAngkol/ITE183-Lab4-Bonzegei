// Local proxy so LAN guests can use voice chat (browsers allow the mic on 127.0.0.1).
import http from 'node:http'
import { isIPv4 } from 'node:net'
import { readPublicFile } from './static-files.js'

const PORT = 8184
const HOST_PORT = 8183
const PRIVATE_NETWORK = /^(26\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/ // 26.x is Radmin

const host = (process.argv[2] || process.env.GAME_ADDRESS || '').trim()
if (!isIPv4(host) || !PRIVATE_NETWORK.test(host)) {
  console.error('Enter only the LAN or Radmin IPv4 address of your trusted host.')
  process.exit(1)
}

// Passes match data and voice signaling through to the host.
function forward(req, res, isEventStream) {
  const upstream = http.request(
    {
      host,
      port: HOST_PORT,
      path: req.url,
      method: req.method,
      headers: { 'x-player': req.headers['x-player'] || '' },
    },
    (response) => {
      res.writeHead(response.statusCode, {
        'Content-Type': isEventStream ? 'text/event-stream' : 'application/json',
      })
      response.on('error', () => res.destroy())
      response.pipe(res)
    },
  )
  upstream.on('error', () => {
    if (!res.headersSent) res.writeHead(502)
    res.end()
  })
  res.on('close', () => upstream.destroy())
  req.pipe(upstream)
}

const server = http.createServer((req, res) => {
  if (req.headers.host !== '127.0.0.1:' + PORT) return res.writeHead(403).end()
  const path = req.url.split('?')[0]
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Frame-Options', 'DENY')

  // Game files come from this computer, not from the host.
  const file = readPublicFile(path)
  if (file) return res.setHeader('Content-Type', file.type).end(file.body)

  const isJoin = path === '/join' && req.method === 'GET'
  const isPost = req.method === 'POST' && ['/voice', '/move'].includes(path)
  const isList = path === '/games' && req.method === 'GET'
  if (!isJoin && !isPost && !isList) return res.writeHead(404).end()
  if (req.headers['sec-fetch-site'] !== 'same-origin') return res.writeHead(403).end()
  forward(req, res, isJoin)
})

server.listen(PORT, '127.0.0.1', () =>
  console.log(`Joining ${host} - open http://127.0.0.1:${PORT}/`),
)
