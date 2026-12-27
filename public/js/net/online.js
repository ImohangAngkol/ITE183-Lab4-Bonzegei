// WebSocket connection for online matches. Only the online server includes this script.
import { showNotice } from '../dom.js'

const RECONNECT_MS = 1800
const BAD_INVITE = 4003

let socket

function signal(data) {
  if (socket?.readyState !== WebSocket.OPEN) throw Error('Game disconnected')
  socket.send(JSON.stringify(data))
}

/** Returns an object that behaves like the EventSource used for LAN matches. */
function open(name) {
  const source = new EventTarget()
  let closed = false

  const connect = () => {
    const protocol = location.protocol === 'https:' ? 'wss://' : 'ws://'
    socket = new WebSocket(protocol + location.host + '/play')
    socket.onopen = () => signal({ name, invite: location.hash.slice(1) })
    socket.onmessage = (e) => {
      const { type, data } = JSON.parse(e.data)
      const event = new MessageEvent(type, { data: JSON.stringify(data) })
      if (type === 'message') source.onmessage(event)
      else source.dispatchEvent(event)
    }
    socket.onclose = (e) => {
      if (closed) return
      if (e.code === BAD_INVITE) {
        showNotice('Open the full invite link including # and the code.')
        return
      }
      source.onerror()
      setTimeout(connect, RECONNECT_MS)
    }
  }

  source.close = () => {
    closed = true
    socket.close()
  }
  source.move = (path) => signal({ move: path.split('?')[1] })
  connect()
  return source
}

window.onlineMatch = { open, signal }
