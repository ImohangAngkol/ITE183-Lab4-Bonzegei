// Checks the game rules. No server needed.
import assert from 'node:assert/strict'
import { BASES as bases, WORLD_CEILING } from '../public/js/shared/constants.js'
import { voiceLines } from '../public/js/shared/voice-lines.js'
import { rocks } from '../server/game/arena.js'
import { Match } from '../server/game/match.js'
const game = new Match()
const a = game.add('Cyan', 0),
  b = game.add('Rose', 0)
assert.deepEqual([a.team, b.team], [0, 1])
const move = (p, input, t) => game.input(p, new URLSearchParams(input), t)
const place = (p, pos) =>
  Object.assign(p, { x: pos.x, y: pos.y, z: pos.z ?? WORLD_CEILING / 2, vx: 0, vy: 0, until: 0 })
place(a, bases[1])
place(b, bases[0])
game.tick(2000)
assert.equal(game.flags[0].carrier, b.id)
assert.equal(game.flags[1].carrier, a.id)
place(a, bases[0])
place(b, { x: 3000, y: 300 })
game.tick(2033)
assert.equal(a.captures, 0)
game.drop(b, 2050)
place(b, { x: 3900, y: 300 })
place(a, { x: 3000, y: 300 })
game.tick(2066)
assert.equal(a.returns, 1)
for (let i = 0; i < 3; i++) {
  place(a, bases[1])
  game.tick(2100 + i * 100)
  place(a, bases[0])
  game.tick(2133 + i * 100)
}
assert.equal(a.points, 340)
assert.equal(game.scores[0], 3)
assert.equal(game.frame(2333).countdown, 5)
game.tick(7400)
assert.equal(a.points, 0)
assert.deepEqual(game.scores, [0, 0])
place(b, bases[0])
game.tick(9000)
place(b, { x: a.x + 242, y: a.y })
for (let i = 0; i < 35; i++) {
  const now = 9100 + 34 * i
  move(a, 'fire=1', now)
  game.tick(now)
}
assert.equal(a.points, 25)
assert.equal(b.hp, 0)
assert(game.flags[0].drop > 0)
game.tick(16000)
assert.equal(b.hp, 3)
assert(game.frame(16000).players[1].shield)
game.tick(21000)
assert.equal(game.flags[0].drop, 0)
const wall = rocks[0]
place(a, { x: wall.x - wall.r - 150, y: wall.y })
place(b, { x: wall.x + wall.r + 150, y: wall.y })
move(a, 'fire=1', 22000)
for (let i = 0; i < 30; i++) game.tick(22000 + i * 34)
assert.equal(b.hp, 3)
move(a, 'forward=1&boost=1', 24000)
for (let i = 0; i < 15; i++) game.tick(24000 + i * 33)
assert(a.x <= rocks[0].x - rocks[0].r - 16)
place(a, bases[1])
game.tick(25000)
game.remove(a, 25001)
assert(game.flags[1].drop > 0)
game.remove(b, 25002)
assert.equal(game.flags[1].drop, 0)
// A bolt already in flight follows the shooter's aim.
const aimed = new Match()
const shooter = aimed.add('Shooter', 0)
place(shooter, { x: 2000, y: 600 })
move(shooter, 'fire=1', 2000)
aimed.tick(2000)
move(shooter, 'yaw=0.5', 2010)
aimed.tick(2033)
const [bolt] = aimed.bullets
assert(Math.abs(Math.atan2(bolt.y - shooter.y, bolt.x - shooter.x) - 0.5) < 1e-9)
console.log('PASS flags, scoring, win, reset, shooting, respawn, cover and disconnect')

// Collisions: ships do not overlap each other or asteroids, and broken rocks are passable.
const arena = new Match()
const one = arena.add('One', 0)
const two = arena.add('Two', 0)
const apart = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
Object.assign(two, { x: one.x, y: one.y, z: one.z })
arena.tick(1)
assert.ok(apart(one, two) >= 119.9, 'ships push apart')
const small = rocks.findIndex((r) => r.small)
for (const index of [1, small]) {
  Object.assign(one, { x: rocks[index].x + 1, y: rocks[index].y, z: rocks[index].z })
  arena.tick(1)
  assert.ok(apart(one, rocks[index]) > rocks[index].r + 50, 'ship is pushed out of asteroid')
}
arena.broken.set(small, Infinity)
Object.assign(one, { x: rocks[small].x, y: rocks[small].y, z: rocks[small].z })
arena.tick(1)
assert.ok(apart(one, rocks[small]) < rocks[small].r, 'broken asteroid is passable')
console.log('PASS collisions')

// Voice lines: one per event for each team, driven by real match snapshots.
const match = new Match()
const cyan = match.add('Cyan', 0),
  rose = match.add('Rose', 0)
let now = 0
let last = { players: [], flags: [] }
const hear = () => {
  match.tick((now += 33))
  const next = structuredClone(match.frame(now))
  const heard = [0, 1].map((team) => voiceLines(last, next, team))
  last = next
  return heard
}
const away = { x: 3000, y: 300 }
place(cyan, away)
place(rose, away)
assert.deepEqual(hear(), [[], []], 'silent on the first snapshot')
place(cyan, bases[1])
assert.deepEqual(hear(), [['red-taken'], ['enemy-stolen']])
place(cyan, away)
hear()
match.drop(cyan, now)
assert.deepEqual(hear(), [[], []], 'silent when dropped')
assert.deepEqual(hear(), [[], []], 'silent when picked up again')
match.drop(cyan, now)
place(cyan, { x: 3000, y: 2000 })
hear()
place(cyan, bases[1])
now += 20000
assert.deepEqual(hear(), [['red-taken'], ['enemy-stolen']], 'returned and stolen in one tick')
place(cyan, bases[0])
assert.deepEqual(hear(), [['red-captured'], ['enemy-captured']])
place(cyan, away)
place(rose, bases[0])
assert.deepEqual(hear(), [['enemy-stolen'], ['blue-taken']])
place(rose, bases[1])
assert.deepEqual(hear(), [['enemy-captured'], ['blue-captured']])
match.reset(now)
assert.deepEqual(hear(), [[], []], 'silent on a new round')
console.log('PASS voice lines')

// The victim is told who destroyed them, for the kill camera.
const duel = new Match()
const hunter = duel.add('Hunter', 0),
  prey = duel.add('Prey', 0)
prey.hp = 1
duel.damage(prey, hunter.id, 0)
const seenBy = (pilot) => duel.frame(1).players.find((p) => p.id === pilot.id)
assert.equal(seenBy(prey).killer, hunter.id)
assert.equal(seenBy(hunter).killer, undefined)
console.log('PASS kill camera')
