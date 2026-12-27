// Local proxy so LAN guests can use voice chat (port 8184).
const http = require('node:http')
const { readFileSync } = require('node:fs')
const { isIPv4 } = require('node:net')
const host = process.argv[2]
if (!isIPv4(host) || !/^(26\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host)) {
  console.error('Enter only the LAN or Radmin IPv4 address of your trusted host.')
  process.exit(1)
}
// Serve the local game files. Only match data and signaling go to the host.
const files = {
  '/': 'index.html',
  '/styles.css': 'styles.css',
  '/three.min.js': 'three.min.js',
  '/skybox.jpg': 'skybox.jpg',
  '/game.js': 'game.js',
  '/voice.js': 'voice.js',
}
http
  .createServer((req, res) => {
    if (req.headers.host !== '127.0.0.1:8184') return res.writeHead(403).end()
    const path = req.url.split('?')[0]
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Frame-Options', 'DENY')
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
    const join = path === '/join' && req.method === 'GET'
    if (!join && !(req.method === 'POST' && ['/voice', '/move'].includes(path)))
      return res.writeHead(404).end()
    if (req.headers['sec-fetch-site'] !== 'same-origin') return res.writeHead(403).end()
    const upstream = http.request(
      {
        host,
        port: 8183,
        path: req.url,
        method: req.method,
        headers: { 'x-player': req.headers['x-player'] || '' },
      },
      (response) => {
        res.writeHead(response.statusCode, {
          'Content-Type': join ? 'text/event-stream' : 'application/json',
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
  })
  .listen(8184, '127.0.0.1', () =>
    console.log('Joining ' + host + ' - open http://127.0.0.1:8184/'),
  )
