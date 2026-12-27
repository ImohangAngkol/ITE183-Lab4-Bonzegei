// Checks two clients against a running server.
const assert = require('node:assert/strict')
const base = 'http://127.0.0.1:8183'
async function join(name) {
  const res = await fetch(base + '/join?name=' + name)
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ''
  async function next() {
    while (!buffer.includes('\n\n')) buffer += (await reader.read()).value
    const i = buffer.indexOf('\n\n'),
      frame = buffer.slice(0, i)
    buffer = buffer.slice(i + 2)
    return JSON.parse(frame.split('data: ')[1])
  }
  return { ...(await next()), next, close: () => reader.cancel() }
}
async function test() {
  const a = await join('One'),
    b = await join('Two')
  assert.notEqual(a.key, b.key)
  const start = await b.next()
  assert.equal(start.players.length, 2)
  await fetch(base + '/move?forward=1', { method: 'POST', headers: { 'x-player': a.key } })
  let frame
  do {
    frame = await b.next()
  } while (frame.players[0].x === start.players[0].x)
  let seen
  do {
    seen = await a.next()
  } while (seen.players[0].x !== frame.players[0].x)
  assert.deepEqual(seen, frame)
  await a.close()
  while ((await b.next()).players.length !== 1) {}
  await b.close()
  console.log('PASS join, shared movement, identical state and disconnect')
}
setTimeout(() => process.exit(1), 5000)
test().then(() => process.exit(0))
