// Game rules: movement, shooting, flags and scoring.
const W = 1440,
  H = 810
const bases = [
  { x: 98, y: H / 2 },
  { x: W - 98, y: H / 2 },
]
const rocks = []
for (const x of [360, 1080]) for (const y of [250, 560]) rocks.push({ x, y, r: 55 })
for (const y of [112, 698]) rocks.push({ x: 720, y, r: 66 })
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
const clamp = (v, min, max) => Math.max(min, Math.min(max, Number(v) || 0))
const home = (team) => ({ ...bases[team], team, carrier: null, drop: 0 })
const fresh = () => ({ points: 0, kills: 0, captures: 0, returns: 0 })
const idle = () => ({ dx: 0, dy: 0, turn: 0, target: null, fire: false, pending: false, until: 0 })
function spawn(p, now) {
  Object.assign(p, idle(), {
    x: p.team ? 1280 : 160,
    y: 405 + [0, -92, 92, -184][p.slot],
    vx: 0,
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
      Object.assign(f, { x: p.x, y: p.y, carrier: null, drop: now + 10000 })
      this.announce(p.name + ' dropped the flag', now)
    }
  }
  input(p, q, now) {
    if (this.end || p.dead) return
    const x = q.get('x'),
      y = q.get('y')
    p.target = q.has('aim') ? { x: clamp(x, 18, W - 18), y: clamp(y, 18, H - 18) } : null
    p.dx = clamp(x, -1, 1)
    p.dy = clamp(y, -1, 1)
    p.turn = p.target ? 0 : clamp(q.get('turn'), -1, 1)
    p.fire = q.has('fire')
    if (p.fire && now >= p.shot) p.pending = true
    p.until = now + 500
    if (
      q.has('boost') &&
      now >= p.ready &&
      (p.target ? distance(p, p.target) > 3 : p.dx || p.dy || p.turn)
    )
      p.ready = now + 3000
  }
  move(p, now) {
    let dx = 0,
      dy = 0
    if (now < p.until) {
      if (p.target) {
        dx = p.target.x - p.x
        dy = p.target.y - p.y
      } else if (p.turn) {
        p.angle += (p.turn * Math.PI) / 24
        dx = Math.cos(p.angle)
        dy = Math.sin(p.angle)
      } else {
        dx = p.dx
        dy = p.dy
      }
    }
    const d = Math.hypot(dx, dy)
    if (d > 0.01 && !p.turn) p.angle = Math.atan2(dy, dx)
    const pace = p.ready - now > 2700 ? 19 : 9
    const speed = p.target ? Math.min(pace, d * 0.24) : pace
    const scale = d > 0.01 ? speed / d : 0
    const blend = !scale || speed < pace ? 0.68 : 0.44
    p.vx += (dx * scale - p.vx) * blend
    p.vy += (dy * scale - p.vy) * blend
    if (Math.hypot(p.vx, p.vy) < 0.02) p.vx = p.vy = 0
    p.x = clamp(p.x + p.vx, 18, W - 18)
    p.y = clamp(p.y + p.vy, 18, H - 18)
    for (const r of rocks) {
      const len = distance(p, r)
      if (len >= r.r + 16) continue
      const nx = (p.x - r.x) / len,
        ny = (p.y - r.y) / len
      p.x = r.x + nx * (r.r + 16)
      p.y = r.y + ny * (r.r + 16)
      const inward = Math.min(0, p.vx * nx + p.vy * ny)
      p.vx -= inward * nx
      p.vy -= inward * ny
    }
    if ((p.fire || p.pending) && now < p.until && now >= p.shot) {
      p.pending = false
      p.shield = 0
      p.shot = now + 300
      this.bullets.push({
        x: p.x,
        y: p.y,
        vx: 24 * Math.cos(p.angle),
        vy: 24 * Math.sin(p.angle),
        owner: p.id,
        team: p.team,
        life: 28,
      })
    }
  }
  fly(b, now) {
    // Two short steps keep fast shots from skipping a ship.
    for (let step = 0; step < 2; step++) {
      b.x += b.vx / 2
      b.y += b.vy / 2
      if (b.x < 0 || b.x > W || b.y < 0 || b.y > H || rocks.some((r) => distance(b, r) < r.r + 4))
        return false
      for (const p of this.players.values()) {
        if (p.team === b.team || p.dead || now < p.shield || distance(p, b) > 20) continue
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
        const defender = alive.find((p) => p.team === f.team && distance(p, f) < 36)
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
        const thief = alive.find((p) => p.team !== f.team && distance(p, f) < 36)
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
      }
    }
    for (const f of this.flags) {
      if (!f.carrier) continue
      const p = this.players.get(f.carrier),
        own = this.flags[p.team]
      if (own.carrier || own.drop || distance(p, bases[p.team]) > 65) continue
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
      hp: p.hp,
      points: p.points,
      kills: p.kills,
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
