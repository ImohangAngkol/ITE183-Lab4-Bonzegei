// Voice chat signaling for the LAN server.
const { randomUUID } = require('node:crypto')

// A fresh membership ID prevents late offers from crossing a channel switch.
module.exports = function voice(clients) {
  function send(c, type, data) {
    c.res.write('event: ' + type + '\ndata: ' + JSON.stringify(data) + '\n\n')
  }
  function roster() {
    for (const c of clients.values()) {
      if (!c.room) continue
      const peers = []
      for (const other of clients.values()) {
        if (other.room === c.room && other !== c)
          peers.push({ id: other.p.id, name: other.p.name, session: other.session })
      }
      send(c, 'roster', { session: c.session, request: c.request, peers })
    }
  }
  async function handle(req, res) {
    const key = req.headers['x-player'],
      c = clients.get(key)
    if (!c) return res.writeHead(403).end()
    let size = 0,
      body = ''
    try {
      for await (const chunk of req) {
        size += chunk.length
        if (size > 32768) return res.writeHead(413).end()
        body += chunk
      }
      if (!clients.has(key)) return res.writeHead(403).end()
      const m = JSON.parse(body)
      if (m.channel === 'off' || m.channel === 'team' || m.channel === 'all') {
        c.room = m.channel === 'team' ? 'team' + c.p.team : m.channel === 'all' ? 'all' : null
        c.request = Number(m.request)
        c.session = randomUUID()
        res
          .writeHead(200, { 'Content-Type': 'application/json' })
          .end(JSON.stringify({ session: c.session }))
        roster()
        return
      }
      const to = [...clients.values()].find((o) => o.session === m.to)
      if (!c.room || c.session !== m.from || !to || to === c || to.room !== c.room)
        return res.writeHead(403).end()
      if (!['offer', 'answer', 'candidate'].includes(m.kind)) return res.writeHead(400).end()
      send(to, 'signal', { from: c.session, to: to.session, kind: m.kind, value: m.value })
      res.writeHead(204).end()
    } catch {
      res.writeHead(400).end()
    }
  }
  return { roster, handle }
}
