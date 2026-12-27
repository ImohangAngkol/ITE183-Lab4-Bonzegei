// WebSocket connection for online matches. Only the online server includes this script.
import { showNotice } from '../dom.js'

const BAD_INVITE = 4003

let socket

function signal(data) {
  if (socket?.readyState !== WebSocket.OPEN) throw Error('Game disconnected')
  socket.send(JSON.stringify(data))
}

/** Returns an object that behaves like the EventSource used for LAN matches. */
function open(params) {
  const source = new EventTarget()
  let closed = false

  const protocol = location.protocol === 'https:' ? 'wss://' : 'ws://'
  socket = new WebSocket(protocol + location.host + '/play')
  socket.onopen = () => signal({ ...params, invite: location.hash.slice(1) })
  socket.onmessage = (e) => {
    const { type, data } = JSON.parse(e.data)
    const event = new MessageEvent(type, { data: JSON.stringify(data) })
    if (type !== 'message') source.dispatchEvent(event)
    else if (!closed) source.onmessage(event)
  }
  socket.onclose = (e) => {
    if (closed) return
    source.onerror()
    if (e.code === BAD_INVITE) showNotice('Open the full invite link including # and the code.')
  }

  source.close = () => {
    closed = true
    socket.close()
  }
  source.move = (path) => signal({ move: path.split('?')[1] })
  return source
}

async function games() {
  const res = await fetch('/games', { headers: { 'x-invite': location.hash.slice(1) } })
  if (!res.ok) throw Error('Invite rejected')
  return res.json()
}

window.onlineMatch = { open, signal, games }
