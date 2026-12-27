// Game rules: the roster, shooting, flags and scoring.
import {
  MAP_SCALE,
  BASES,
  BULLET_LIFE,
  BULLET_SPEED,
  isCarrier,
  ROCK_HIT_PADDING,
  SHIP_HIT_RADIUS,
  SHOTS_FOLLOW_AIM,
  MAX_PLAYERS,
  WINNING_SCORE,
  WORLD_CEILING,
  WORLD_DEPTH,
  WORLD_WIDTH,
} from '../../public/js/shared/constants.js'
import { rocks } from './arena.js'
import { distance } from './math.js'
import { applyInput, freshStats, heading, movePilot, spawn } from './pilot.js'

const FIRE_INTERVAL_MS = 200
const BULLET_SUBSTEPS = 4 // keeps fast shots from skipping past a ship
const RESPAWN_MS = 3000
const FLAG_REACH = 90
const CAPTURE_REACH = 160 * MAP_SCALE // matches the size of the base rings
const FLAG_RETURN_MS = 10000
const ROUND_RESET_MS = 5000
const EVENT_MS = 2400
const POINTS = { capture: 100, return: 40, tag: 25 }

const homeFlag = (team) => ({ ...BASES[team], team, carrier: null, drop: 0 })

export class Match {
  constructor() {
    this.players = new Map()
    this.serial = 0
    this.reset(0)
  }

  reset(now) {
    this.flags = [homeFlag(0), homeFlag(1)]
    this.scores = [0, 0]
    this.bullets = []
    this.end = 0
    this.event = ''
    this.eventUntil = 0
    for (const pilot of this.players.values()) {
      Object.assign(pilot, freshStats())
      spawn(pilot, now)
    }
  }

  /** Adds a pilot to the smaller team. Returns undefined when the arena is full. */
  add(name, now) {
    const all = [...this.players.values()]
    if (all.length >= MAX_PLAYERS) return
    const team = Number(all.filter((p) => p.team === 0).length > all.length / 2)
    const slot = [0, 1, 2, 3].find((i) => !all.some((p) => p.team === team && p.slot === i))
    const id = ++this.serial
    const pilot = {
      id,
      team,
      slot,
      name: (name || '').trim().slice(0, 16) || 'Pilot ' + id,
      ...freshStats(),
    }
    spawn(pilot, now)
    this.players.set(id, pilot)
    return pilot
  }

  remove(pilot, now) {
    this.drop(pilot, now)
    this.players.delete(pilot.id)
    this.bullets = this.bullets.filter((b) => b.owner !== pilot.id)
    if (!this.players.size) this.reset(now)
  }

  input(pilot, query, now) {
    if (this.end || pilot.dead) return
    applyInput(pilot, query, now)
  }

  announce(text, now) {
    this.event = text
    this.eventUntil = now + EVENT_MS
  }

  /** Drops the enemy flag where the pilot is, if they are carrying it. */
  drop(pilot, now) {
    const flag = this.flags[1 - pilot.team]
    if (flag.carrier !== pilot.id) return
    const { x, y, z } = pilot
    Object.assign(flag, { x, y, z, carrier: null, drop: now + FLAG_RETURN_MS })
    this.announce(pilot.name + ' dropped the flag', now)
  }

  tick(now) {
    if (this.end) {
      if (now >= this.end) this.reset(now)
      return
    }
    for (const pilot of this.players.values()) {
      if (pilot.dead && now >= pilot.dead) spawn(pilot, now)
      if (!pilot.dead) {
        movePilot(pilot, now, isCarrier(this.flags, pilot))
        this.fireWeapon(pilot, now)
      }
    }
    this.bullets = this.bullets.filter((b) => this.flyBullet(b, now))
    this.updateFlags(now)
    this.scoreCaptures(now)
  }

  fireWeapon(pilot, now) {
    const active = now < pilot.until
    if (!(pilot.fire || pilot.pending) || !active || now < pilot.shot) return
    const { flat, up, cos, sin } = heading(pilot)
    pilot.pending = false
    pilot.shield = 0
    pilot.shot = now + FIRE_INTERVAL_MS
    this.bullets.push({
      x: pilot.x,
      y: pilot.y,
      z: pilot.z,
      vx: BULLET_SPEED * cos * flat,
      vy: BULLET_SPEED * sin * flat,
      vz: BULLET_SPEED * up,
      n: (this.shotId = (this.shotId || 0) + 1),
      owner: pilot.id,
      team: pilot.team,
      life: BULLET_LIFE,
      travelled: 0,
    })
  }

  /** Moves a bullet one tick. Returns false once it should be removed. */
  flyBullet(bullet, now) {
    for (let step = 0; step < BULLET_SUBSTEPS; step++) {
      this.advanceBullet(bullet)
      if (this.hitsScenery(bullet)) return false
      const target = this.findTarget(bullet, now)
      if (target) {
        this.damage(target, bullet.owner, now)
        return false
      }
    }
    return --bullet.life > 0
  }

  /** Moves a bullet one substep, keeping it on the shooter's line of fire while they are alive. */
  advanceBullet(bullet) {
    const shooter = this.players.get(bullet.owner)
    bullet.travelled += BULLET_SPEED / BULLET_SUBSTEPS
    if (SHOTS_FOLLOW_AIM && !shooter.dead) {
      const { flat, up, cos, sin } = heading(shooter)
      bullet.vx = BULLET_SPEED * cos * flat
      bullet.vy = BULLET_SPEED * sin * flat
      bullet.vz = BULLET_SPEED * up
      bullet.x = shooter.x + cos * flat * bullet.travelled
      bullet.y = shooter.y + sin * flat * bullet.travelled
      bullet.z = shooter.z + up * bullet.travelled
      return
    }
    bullet.x += bullet.vx / BULLET_SUBSTEPS
    bullet.y += bullet.vy / BULLET_SUBSTEPS
    bullet.z += bullet.vz / BULLET_SUBSTEPS
  }

  hitsScenery({ x, y, z }) {
    return (
      x < 0 ||
      x > WORLD_WIDTH ||
      y < 0 ||
      y > WORLD_DEPTH ||
      z < 0 ||
      z > WORLD_CEILING ||
      rocks.some((rock) => distance({ x, y, z }, rock) < rock.r + ROCK_HIT_PADDING)
    )
  }

  findTarget(bullet, now) {
    for (const pilot of this.players.values()) {
      if (pilot.team === bullet.team || pilot.dead || now < pilot.shield) continue
      if (distance(pilot, bullet) <= SHIP_HIT_RADIUS) return pilot
    }
  }

  damage(victim, shooterId, now) {
    const shooter = this.players.get(shooterId)
    shooter.hits++
    if (--victim.hp !== 0) return
    victim.dead = now + RESPAWN_MS
    shooter.kills++
    shooter.points += POINTS.tag
    this.drop(victim, now)
    this.announce(`${shooter.name} tagged ${victim.name}   +${POINTS.tag}`, now)
  }

  /** Handles returning, stealing and carrying flags. */
  updateFlags(now) {
    const alive = [...this.players.values()].filter((p) => !p.dead)
    for (const flag of this.flags) {
      if (flag.drop) this.returnDroppedFlag(flag, alive, now)
      if (!flag.carrier) {
        const thief = alive.find((p) => p.team !== flag.team && distance(p, flag) < FLAG_REACH)
        if (thief) {
          flag.carrier = thief.id
          flag.drop = 0
          thief.shield = 0
          this.announce(thief.name + ' stole the flag', now)
        }
      }
      if (flag.carrier) {
        const { x, y, z } = this.players.get(flag.carrier)
        Object.assign(flag, { x, y, z })
      }
    }
  }

  returnDroppedFlag(flag, alive, now) {
    const defender = alive.find((p) => p.team === flag.team && distance(p, flag) < FLAG_REACH)
    if (now < flag.drop && !defender) return
    if (defender && now < flag.drop) {
      defender.returns++
      defender.points += POINTS.return
      this.announce(`${defender.name} returned the flag   +${POINTS.return}`, now)
    }
    Object.assign(flag, homeFlag(flag.team))
  }

  scoreCaptures(now) {
    for (const flag of this.flags) {
      if (!flag.carrier) continue
      const pilot = this.players.get(flag.carrier)
      const own = this.flags[pilot.team]
      if (own.carrier || own.drop || distance(pilot, BASES[pilot.team]) > CAPTURE_REACH) continue
      Object.assign(flag, homeFlag(flag.team))
      pilot.captures++
      pilot.points += POINTS.capture
      this.announce(`${pilot.name} captured the flag   +${POINTS.capture}`, now)
      if (++this.scores[pilot.team] === WINNING_SCORE) this.end = now + ROUND_RESET_MS
    }
  }

  /** The snapshot broadcast to every browser. */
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
