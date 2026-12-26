// WebSocket connection for online matches.
window.onlineMatch = (() => {
  let socket
  function signal(data) {
    if (socket?.readyState !== 1) throw Error('Game disconnected')
    socket.send(JSON.stringify(data))
  }
  function open(name) {
    const source = new EventTarget()
    let closed = false
    const connect = () => {
      socket = new WebSocket(
        (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/play',
      )
      socket.onopen = () => signal({ name, invite: location.hash.slice(1) })
      socket.onmessage = (e) => {
        const { type, data } = JSON.parse(e.data)
        const event = new MessageEvent(type, { data: JSON.stringify(data) })
        if (type === 'message') source.onmessage(event)
        else source.dispatchEvent(event)
      }
      socket.onclose = (e) => {
        if (closed) return
        if (e.code === 4003) {
          document.getElementById('notice').hidden = false
          document.getElementById('notice').textContent =
            'Open the full invite link including # and the code.'
          return
        }
        source.onerror()
        setTimeout(connect, 1800)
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
  return { open, signal }
})()
