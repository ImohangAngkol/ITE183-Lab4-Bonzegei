// Checks two clients against a running server.
import assert from 'node:assert/strict'
const base = 'http://127.0.0.1:8183'
async function join(query) {
  const res = await fetch(base + '/join?' + query)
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
  const games = async () => (await fetch(base + '/games')).json()
  const a = await join('name=One&create=Alpha')
  const [{ id }] = await games()
  const b = await join('name=Two&room=' + id)
  const other = await join('name=Three&create=Beta')
  assert.deepEqual(
    (await games()).map((g) => [g.name, g.players]),
    [['Alpha', 2], ['Beta', 1]],
  )
  assert.equal((await other.next()).players.length, 1) // games are isolated
  await other.close()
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
  while ((await games()).length) await new Promise((r) => setTimeout(r, 50)) // empty games close
  console.log('PASS lobby, isolation, join, shared movement, identical state and disconnect')
}
setTimeout(() => process.exit(1), 5000)
test().then(() => process.exit(0))
