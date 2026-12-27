// Voice chat signaling shared by the LAN and online servers.
// A member is one connected player: { pilot, sendEvent(type, data), room, request, session }.
import { randomUUID } from 'node:crypto'

const CHANNELS = ['off', 'team', 'all']
const SIGNAL_KINDS = ['offer', 'answer', 'candidate']

export const isChannelRequest = (message) => CHANNELS.includes(message.channel)

/** getMembers returns every currently connected member. */
export function createVoiceRooms(getMembers) {
  // Tells everyone in a voice room who else is in it.
  function sendRosters() {
    const members = [...getMembers()]
    for (const member of members) {
      if (!member.room) continue
      const peers = members
        .filter((other) => other !== member && other.room === member.room)
        .map((other) => ({ id: other.pilot.id, name: other.pilot.name, session: other.session }))
      member.sendEvent('roster', { session: member.session, request: member.request, peers })
    }
  }

  // A fresh session ID prevents late offers from crossing a channel switch.
  // Call sendRosters() afterwards.
  function switchChannel(member, { channel, request }) {
    const rooms = { team: 'team' + member.pilot.team, all: 'all', off: null }
    member.room = rooms[channel]
    member.request = Number(request)
    member.session = randomUUID()
    return member.session
  }

  /** Forwards a WebRTC message to a peer in the same room. Returns an HTTP status. */
  function relay(member, { from, to, kind, value }) {
    const target = [...getMembers()].find((other) => other.session === to)
    const allowed =
      member.room &&
      member.session === from &&
      target &&
      target !== member &&
      target.room === member.room
    if (!allowed) return 403
    if (!SIGNAL_KINDS.includes(kind)) return 400
    target.sendEvent('signal', { from: member.session, to: target.session, kind, value })
    return 204
  }

  return { sendRosters, switchChannel, relay }
}
