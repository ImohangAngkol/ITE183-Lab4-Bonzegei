// Game rules: movement, shooting, flags and scoring.
const W = 7200,
  H = 4050,
  TOP = 1500 // ceiling: z is altitude
const bases = [
  { x: 490, y: H / 2, z: TOP / 2 },
  { x: W - 490, y: H / 2, z: TOP / 2 },
]
// Obstacles are spheres for collision; "kind" only changes how they look.
const rocks = [{ x: W / 2, y: H / 2, z: TOP / 2, r: 350, kind: 'planet' }]
let seed = 7
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const clear = (o) =>
  bases.every((b) => Math.hypot(o.x - b.x, o.y - b.y) > 700) &&
  Math.hypot(o.x - W / 2, o.y - H / 2) > 850
// Both halves mirror each other so neither team has an advantage.
while (rocks.length < 91) {
  const kind = rocks.length % 10 === 1 ? 'crystal' : 'rock'
  const o = {
    x: 700 + random() * (W / 2 - 900),
    y: 150 + random() * (H - 300),
    z: 120 + random() * (TOP - 240),
    r: kind === 'crystal' ? 170 : 70 + random() * 110,
    kind,
  }
  if (clear(o)) rocks.push(o, { ...o, x: W - o.x })
}
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
const clamp = (v, min, max) => Math.max(min, Math.min(max, Number(v) || 0))
const home = (team) => ({ ...bases[team], team, carrier: null, drop: 0 })
const fresh = () => ({ points: 0, kills: 0, captures: 0, returns: 0, hits: 0 })
const idle = () => ({ forward: 0, strafe: 0, pitch: 0, fire: false, pending: false, until: 0 })
function spawn(p, now) {
  Object.assign(p, idle(), {
    x: p.team ? W - 650 : 650,
    y: H / 2 + [0, -200, 200, -400][p.slot],
    z: TOP / 2,
    vx: 0,
    vz: 0,
    clientAt: 0,
    vy: 0,
    angle: p.team ? Math.PI : 0,
    hp: 3,
    dead: 0,
    shield: now + 1500,
    ready: 0,
    shot: 0,
  })
}
class Match {
  constructor() {
    this.players = new Map()
    this.serial = 0
    this.reset(0)
  }
  reset(now) {
    this.flags = [home(0), home(1)]
    this.scores = [0, 0]
    this.bullets = []
    this.end = 0
    this.event = ''
    this.eventUntil = 0
    for (const p of this.players.values()) {
      Object.assign(p, fresh())
      spawn(p, now)
    }
  }
  add(name, now) {
    const all = [...this.players.values()]
    if (all.length >= 8) return
    const team = Number(all.filter((p) => p.team === 0).length > all.length / 2)
    const slot = [0, 1, 2, 3].find((i) => !all.some((p) => p.team === team && p.slot === i))
    const id = ++this.serial
    const p = {
      id,
      team,
      slot,
      name: (name || '').trim().slice(0, 16) || 'Pilot ' + id,
      ...fresh(),
    }
    spawn(p, now)
    this.players.set(id, p)
    return p
  }
  remove(p, now) {
    this.drop(p, now)
    this.players.delete(p.id)
    this.bullets = this.bullets.filter((b) => b.owner !== p.id)
    if (!this.players.size) this.reset(now)
  }
  announce(text, now) {
    this.event = text
    this.eventUntil = now + 2400
  }
  drop(p, now) {
    const f = this.flags[1 - p.team]
    if (f.carrier === p.id) {
      Object.assign(f, { x: p.x, y: p.y, z: p.z, carrier: null, drop: now + 10000 })
      this.announce(p.name + ' dropped the flag', now)
    }
  }
  input(p, q, now) {
    if (this.end || p.dead) return
    p.forward = clamp(q.get('forward'), -1, 1)
    p.strafe = clamp(q.get('strafe'), -1, 1)
    if (q.has('yaw')) p.angle = clamp(q.get('yaw'), -7, 7)
    if (q.has('pitch')) p.pitch = clamp(q.get('pitch'), -3.2, 3.2)
    const roll = Math.sign(Number(q.get('roll')) || 0)
    if (roll && now >= (p.rollReady || 0)) {
      p.rollReady = now + 1200
      p.rolls = (p.rolls || 0) + 1
      p.rollDir = roll
      p.vx -= Math.sin(p.angle) * roll * 60
      p.vy += Math.cos(p.angle) * roll * 60
    }
    // The pilot's own browser leads its movement. Jumps faster than a ship can fly are ignored.
    if (q.has('x')) {
      const to = {
        x: clamp(q.get('x'), 18, W - 18),
        y: clamp(q.get('y'), 18, H - 18),
        z: clamp(q.get('z'), 18, TOP - 18),
      }
      const reach = 500 + 2500 * Math.min(1, (now - (p.clientAt || now)) / 1000)
      if (distance(p, to) <= reach) {
        Object.assign(p, to)
        p.clientAt = now
      }
    }
    p.fire = q.has('fire')
    if (p.fire && now >= p.shot) p.pending = true
    p.until = now + 500
    if (q.has('boost') && now >= p.ready && (p.forward || p.strafe)) p.ready = now + 3000
  }
  move(p, now) {
    const active = now < p.until
    const flat = Math.cos(p.pitch),
      up = Math.sin(p.pitch)
    const cos = Math.cos(p.angle),
      sin = Math.sin(p.angle)
    const f = active ? p.forward : 0,
      s = active ? p.strafe : 0
    const dx = f * cos * flat - s * sin,
      dy = f * sin * flat + s * cos,
      dz = f * up
    const d = Math.hypot(dx, dy, dz)
    const pace = p.ready - now > 1800 ? 24 : 15
    const scale = d > 0.01 ? pace / d : 0
    const blend = scale ? 0.12 : 0.045 // keep in step with predict() in the client
    const led = p.clientAt && now - p.clientAt < 500
    for (const [v, axis, want] of [
      ['vx', 'x', dx],
      ['vy', 'y', dy],
      ['vz', 'z', dz],
    ]) {
      if (led) {
        p[v] = 0
        continue
      }
      p[v] += (want * scale - p[v]) * blend
      if (Math.abs(p[v]) < 0.02) p[v] = 0
      p[axis] += p[v]
    }
    p.x = clamp(p.x, 18, W - 18)
    p.y = clamp(p.y, 18, H - 18)
    p.z = clamp(p.z, 18, TOP - 18)
    for (const r of rocks) {
      const len = distance(p, r)
      if (len >= r.r + 40 || !len) continue
      const n = { x: (p.x - r.x) / len, y: (p.y - r.y) / len, z: (p.z - r.z) / len }
      const inward = Math.min(0, p.vx * n.x + p.vy * n.y + p.vz * n.z)
      for (const axis of ['x', 'y', 'z']) {
        p[axis] = r[axis] + n[axis] * (r.r + 40)
        p['v' + axis] -= inward * n[axis]
      }
    }
    if ((p.fire || p.pending) && active && now >= p.shot) {
      p.pending = false
      p.shield = 0
      p.shot = now + 200
      this.bullets.push({
        x: p.x,
        y: p.y,
        z: p.z,
        vx: 90 * cos * flat,
        vy: 90 * sin * flat,
        vz: 90 * up,
        n: (this.shotId = (this.shotId || 0) + 1),
        owner: p.id,
        team: p.team,
        life: 30,
      })
    }
  }
  fly(b, now) {
    // Two short steps keep fast shots from skipping a ship.
    for (let step = 0; step < 4; step++) {
      b.x += b.vx / 4
      b.y += b.vy / 4
      b.z += b.vz / 4
      if (
        b.x < 0 ||
        b.x > W ||
        b.y < 0 ||
        b.y > H ||
        b.z < 0 ||
        b.z > TOP ||
        rocks.some((r) => distance(b, r) < r.r + 4)
      )
        return false
      for (const p of this.players.values()) {
        if (p.team === b.team || p.dead || now < p.shield || distance(p, b) > 90) continue
        this.players.get(b.owner).hits++
        if (--p.hp === 0) {
          p.dead = now + 3000
          const shooter = this.players.get(b.owner)
          shooter.kills++
          shooter.points += 25
          this.drop(p, now)
          this.announce(shooter.name + ' tagged ' + p.name + '   +25', now)
        }
        return false
      }
    }
    return --b.life > 0
  }
  tick(now) {
    if (this.end) {
      if (now >= this.end) this.reset(now)
      return
    }
    for (const p of this.players.values()) {
      if (p.dead && now >= p.dead) spawn(p, now)
      if (!p.dead) this.move(p, now)
    }
    this.bullets = this.bullets.filter((b) => this.fly(b, now))
    const alive = [...this.players.values()].filter((p) => !p.dead)
    for (const f of this.flags) {
      if (f.drop) {
        const defender = alive.find((p) => p.team === f.team && distance(p, f) < 90)
        if (now >= f.drop || defender) {
          if (defender && now < f.drop) {
            defender.returns++
            defender.points += 40
            this.announce(defender.name + ' returned the flag   +40', now)
          }
          Object.assign(f, home(f.team))
        }
      }
      if (!f.carrier) {
        const thief = alive.find((p) => p.team !== f.team && distance(p, f) < 90)
        if (thief) {
          f.carrier = thief.id
          f.drop = 0
          thief.shield = 0
          this.announce(thief.name + ' stole the flag', now)
        }
      }
      if (f.carrier) {
        const p = this.players.get(f.carrier)
        f.x = p.x
        f.y = p.y
        f.z = p.z
      }
    }
    for (const f of this.flags) {
      if (!f.carrier) continue
      const p = this.players.get(f.carrier),
        own = this.flags[p.team]
      if (own.carrier || own.drop || distance(p, bases[p.team]) > 160) continue
      Object.assign(f, home(f.team))
      p.captures++
      p.points += 100
      this.announce(p.name + ' captured the flag   +100', now)
      if (++this.scores[p.team] === 3) this.end = now + 5000
    }
  }
  frame(now) {
    const players = Array.from(this.players.values(), (p) => ({
      id: p.id,
      team: p.team,
      name: p.name,
      x: p.x,
      y: p.y,
      angle: p.angle,
      z: p.z,
      pitch: p.pitch,
      hp: p.hp,
      points: p.points,
      kills: p.kills,
      hits: p.hits,
      rolls: p.rolls || 0,
      rollDir: p.rollDir || 1,
      returns: p.returns,
      captures: p.captures,
      shield: p.shield > now,
      respawn: Math.max(0, Math.ceil((p.dead - now) / 1000)),
      cooldown: Math.max(0, p.ready - now),
    }))
    return {
      players,
      scores: this.scores,
      flags: this.flags,
      bullets: this.bullets,
      event: now < this.eventUntil ? this.event : '',
      countdown: Math.max(0, Math.ceil((this.end - now) / 1000)),
    }
  }
}
module.exports = { Match, bases, rocks, W, H }
