// The list of open games. Each has its own match, members and voice rooms.
import { MAX_PLAYERS } from '../public/js/shared/constants.js'
import { Match } from './game/match.js'
import { createVoiceRooms } from './voice-rooms.js'

const MAX_GAMES = 8

// Two decimals are plenty, and keep every update much smaller.
const round = (_, value) =>
  typeof value === 'number' && !Number.isInteger(value) ? Math.round(value * 100) / 100 : value

export function createLobby() {
  const games = new Map() // id -> game
  let serial = 0

  const list = () =>
    Array.from(games.values(), ({ id, name, match, members }) => ({
      id,
      name,
      players: members.size,
      max: MAX_PLAYERS,
      scores: match.scores,
    }))

  /** Creates a game (create = its name) or joins one (room = its id). Returns why it failed, if it did. */
  function enter(member, { name, create, room }, now) {
    let game = games.get(Number(room))
    if (typeof create === 'string') {
      if (games.size >= MAX_GAMES) return 'Too many open games. Join one instead.'
      const match = new Match()
      const members = new Set()
      game = { id: ++serial, match, members, voice: createVoiceRooms(() => members) }
      game.name = create.trim().slice(0, 24) || `Game ${game.id}`
    }
    if (!game) return 'That game has ended.'
    const pilot = game.match.add(name, now)
    if (!pilot) return 'That game is full.'
    games.set(game.id, game)
    game.members.add(member)
    Object.assign(member, { game, pilot })
  }

  /** Removes a member, and the game once it is empty. */
  function leave(member, now) {
    const { game, pilot } = member
    if (!game?.members.delete(member)) return
    game.match.remove(pilot, now)
    game.voice.sendRosters()
    if (!game.members.size) games.delete(game.id)
  }

  /** Advances every game and hands each member its game's latest frame. */
  function tick(now, deliver) {
    for (const { match, members } of games.values()) {
      match.tick(now)
      const frame = JSON.stringify(match.frame(now), round)
      for (const member of members) deliver(member, frame)
    }
  }

  return { list, enter, leave, tick }
}
