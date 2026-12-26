// Browser client: WebGL rendering, input and HUD.
const $ = (s) => document.querySelector(s)
const canvas = $('canvas'),
  gl = canvas.getContext('webgl', { antialias: true })
const form = $('form'),
  notice = $('#notice')
function message(s) {
  notice.hidden = !s
  notice.textContent = s
}
if (!gl) {
  form.hidden = true
  message('WebGL unavailable. Enable hardware acceleration and reload.')
  throw Error('WebGL unavailable')
}
const program = gl.createProgram()
function shader(type, source) {
  const s = gl.createShader(type)
  gl.shaderSource(s, source)
  gl.compileShader(s)
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s))
  gl.attachShader(program, s)
}
shader(
  gl.VERTEX_SHADER,
  'attribute vec2 pos; attribute vec4 tint; varying lowp vec4 c; void main(){c=tint;gl_Position=vec4(pos.x/720.-1.,1.-pos.y/405.,0.,1.);}',
)
shader(
  gl.FRAGMENT_SHADER,
  'precision mediump float; varying lowp vec4 c; void main(){gl_FragColor=c;}',
)
gl.linkProgram(program)
gl.useProgram(program)
gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
for (const [name, size, offset] of [
  ['pos', 2, 0],
  ['tint', 4, 8],
]) {
  const a = gl.getAttribLocation(program, name)
  gl.enableVertexAttribArray(a)
  gl.vertexAttribPointer(a, size, gl.FLOAT, false, 24, offset)
}
gl.enable(gl.BLEND)
gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
gl.clearColor(0.035, 0.055, 0.135, 1)
let vertices = []
function tri(hex, x, y, u, v, w, z, alpha = 1) {
  const n = parseInt(hex.slice(1), 16)
  const c = [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, alpha]
  vertices.push(x, y, ...c, u, v, ...c, w, z, ...c)
}
function disk(x, y, r, c, a) {
  for (let i = 0; i < 32; i++) {
    const t = (i * Math.PI) / 16,
      s = ((i + 1) * Math.PI) / 16
    tri(
      c,
      x,
      y,
      x + r * Math.cos(t),
      y + r * Math.sin(t),
      x + r * Math.cos(s),
      y + r * Math.sin(s),
      a,
    )
  }
}
const teams = ['CYAN', 'ROSE'],
  colors = ['#53f4e1', '#ff7697']
const boost = $('#boost'),
  fire = $('#fire'),
  keys = new Set(),
  sprites = new Map(),
  sparks = []
let key,
  id,
  target,
  source,
  lastDraw = 0,
  boostRequest = false,
  trigger = false,
  tap = false
let state = { players: [], bullets: [], flags: [] }
function box(x, y, w, h, c, a = 1) {
  tri(c, x, y, x + w, y, x, y + h, a)
  tri(c, x + w, y, x + w, y + h, x, y + h, a)
}
function ring(x, y, r, c, a, width = 2) {
  for (let i = 0; i < 48; i++) {
    const t = (i * Math.PI) / 24,
      u = ((i + 1) * Math.PI) / 24
    const pt = (d, b) => [x + d * Math.cos(b), y + d * Math.sin(b)]
    tri(c, ...pt(r, t), ...pt(r, u), ...pt(r - width, t), a)
    tri(c, ...pt(r - width, t), ...pt(r, u), ...pt(r - width, u), a)
  }
}
function background(bases, rocks) {
  vertices = []
  colors.forEach((c, i) => {
    box(i * 720, 0, 720, 810, c, 0.035)
    for (let j = 1; j <= 6; j++) disk(i * 1440, 405, 100 * j, c, 0.025)
  })
  for (let i = 0; i < 640; i++) {
    const x = Math.random() * 1440,
      y = Math.random() * 810,
      r = Math.random() * 2 + 0.5
    tri('#cceaff', x - r, y, x + r, y, x, y - r, Math.random() * 0.75 + 0.15)
  }
  for (let i = 0; i < 1440; i += 60) box(i, 0, 1, 810, '#a6baff', 0.055)
  for (let i = 0; i < 810; i += 60) box(0, i + 15, 1440, 1, '#a6baff', 0.055)
  for (let i = 0; i < 810; i += 28) box(719, i, 2, 15, '#a6baff', 0.38)
  ring(720, 405, 110, '#a6baff', 0.24)
  bases.forEach(({ x, y }, team) => {
    const c = colors[team]
    disk(x, y, 65, c, 0.15)
    ring(x, y, 65, c, 0.95, 4)
    ring(x, y, 78, c, 0.32)
    ring(x, y, 43, c, 0.3)
    for (const side of [-1, 1]) {
      const s = team ? -1 : 1
      for (let j = 0; j < 3; j++) {
        const a = x + s * (100 + j * 23)
        tri(c, a, y + side * 13, a + s * 14, y, a + s * 6, y, 0.6)
      }
    }
  })
  for (const { x, y, r } of rocks) {
    disk(x, y, r + 6, '#06091a', 0.58)
    disk(x, y, r, '#7781ab', 1)
    disk(x, y + 2, r - 3, '#39456c', 1)
    for (let i = 0; i < 9; i++) {
      const a = (i * Math.PI * 2) / 9,
        b = a + 0.7
      tri(
        i % 2 ? '#515e85' : '#293253',
        x - 11,
        y - 8,
        x + (r - 4) * Math.cos(a),
        y + (r - 4) * Math.sin(a),
        x + (r - 4) * Math.cos(b),
        y + (r - 4) * Math.sin(b),
        0.8,
      )
    }
    for (const [dx, dy, size] of [
      [-0.32, -0.3, 0.24],
      [0.35, 0.17, 0.18],
      [-0.21, 0.47, 0.11],
    ]) {
      disk(x + dx * r, y + dy * r, size * r, '#818bb3', 0.5)
      disk(x + dx * r, y + dy * r - 2, size * r, '#202a49', 0.9)
    }
  }
  return vertices
}
let sky = background(
  [
    { x: 98, y: 405 },
    { x: 1342, y: 405 },
  ],
  [],
)
function flag(x, y, c, t) {
  disk(x, y, 27, c, 0.12)
  box(x - 9, y - 27, 4, 43, '#ffffff')
  const wave = Math.sin(t / 150) * 3
  tri(c, x - 5, y - 27, x + 24, y - 27 + wave, x - 5, y - 6)
  tri(c, x - 5, y - 6, x + 12, y - 17 + wave, x + 24, y - 6 + wave)
  disk(x - 7, y - 29, 4, '#fff6c3', 1)
}
function draw(t) {
  const dt = Math.min(100, t - lastDraw)
  lastDraw = t
  vertices = sky.slice()
  for (const f of state.flags)
    if (!f.carrier) {
      flag(f.x, f.y, colors[f.team], t)
      if (f.drop) ring(f.x, f.y, 32 + 6 * Math.sin(t / 125), '#ffd36c', 0.95)
    }
  for (const b of state.bullets) {
    disk(b.x, b.y, 11, colors[b.team], 0.3)
    tri(
      colors[b.team],
      b.x - b.vx,
      b.y - b.vy,
      b.x + b.vy * 0.2,
      b.y - b.vx * 0.2,
      b.x - b.vy * 0.2,
      b.y + b.vx * 0.2,
    )
    disk(b.x, b.y, 4, '#fffade', 1)
  }
  for (let i = sparks.length - 1; i >= 0; i--) {
    const { x, y, start, c } = sparks[i],
      age = (t - start) / 430
    if (age >= 1) {
      sparks.splice(i, 1)
      continue
    }
    for (let j = 0; j < 16; j++) {
      const a = (j * Math.PI) / 8,
        r = 15 + (42 + (j % 3) * 12) * age,
        u = Math.cos(a),
        v = Math.sin(a)
      tri(
        j % 2 ? '#ffedab' : c,
        x + r * u,
        y + r * v,
        x + (r - 12) * u + 3 * v,
        y + (r - 12) * v - 3 * u,
        x + (r - 12) * u - 3 * v,
        y + (r - 12) * v + 3 * u,
        1 - age,
      )
    }
  }
  for (const p of state.players) {
    const s = sprites.get(p.id)
    if (!s || !p.hp) continue
    const delta = p.angle - s.angle
    s.angle += Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-dt / 45))
    const follow = 1 - Math.exp(-dt / 32)
    const dx = p.x - s.x,
      dy = p.y - s.y
    s.x += dx * follow
    s.y += dy * follow
    const { x, y, angle } = s,
      c = colors[p.team],
      fast = p.cooldown > 2700
    if (Math.hypot(dx, dy) > 1) s.trail.push({ x, y, t, fast })
    s.trail = s.trail.filter((q) => t - q.t < (q.fast ? 320 : 140))
    for (const q of s.trail) {
      const fade = 1 - (t - q.t) / (q.fast ? 320 : 140)
      disk(q.x, q.y, (q.fast ? 10 : 5) * fade, c, 0.3 * fade)
    }
    const pt = (u, v) => [
      x + u * Math.cos(angle) - v * Math.sin(angle),
      y + u * Math.sin(angle) + v * Math.cos(angle),
    ]
    disk(x, y, 26, c, 0.15)
    if (p.shield) ring(x, y, 29, c, 0.8)
    if (p.id === id) ring(x, y, 24, '#ffffff', 0.65)
    tri(fast ? '#ffffff' : c, ...pt(-8, -5), ...pt(-8, 5), ...pt(fast ? -45 : -22, 0), 0.8)
    tri(c, ...pt(21, 0), ...pt(-15, -14), ...pt(-7, 0))
    tri(c, ...pt(21, 0), ...pt(-15, 14), ...pt(-7, 0), 0.75)
    tri('#ffffff', ...pt(14, 0), ...pt(-6, -5), ...pt(-6, 5))
    for (let j = 0; j < 3; j++)
      box(x - 17 + j * 12, y > 774 ? y - 27 : y + 25, 10, 4, j < p.hp ? c : '#45516a')
    if (state.flags[1 - p.team].carrier === p.id)
      flag(x > 1380 ? x - 35 : x + 30, y < 60 ? y + 30 : y - 10, colors[1 - p.team], t)
    s.label.style.left = Math.max(7, Math.min(93, x / 14.4)) + '%'
    s.label.style.top = Math.max(4, (y - 29) / 8.1) + '%'
  }
  gl.clear(gl.COLOR_BUFFER_BIT)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.DYNAMIC_DRAW)
  gl.drawArrays(gl.TRIANGLES, 0, vertices.length / 6)
  requestAnimationFrame(draw)
}
requestAnimationFrame(draw)
let board = ''
function update() {
  const me = state.players.find((p) => p.id === id)
  if (!me) return
  const own = state.flags[me.team],
    enemy = state.flags[1 - me.team]
  const carrying = enemy.carrier === id,
    away = own.carrier || own.drop
  $('#hint').textContent = carrying
    ? away
      ? 'You have the flag! Recover yours before scoring.'
      : 'Bring the flag to your ' + teams[me.team] + ' ring!'
    : away
      ? 'Recover your flag!'
      : 'Steal the ' + teams[1 - me.team] + ' flag and return to base.'
  $('#statusText').textContent =
    teams[me.team] + ' · ' + me.hp + '/3 HP · ' + state.players.length + '/8'
  $('#statusText').style.color = colors[me.team]
  $('#event').textContent = state.event
  message(
    state.countdown
      ? teams[state.scores.indexOf(3)] + ' wins! New round in ' + state.countdown + 's'
      : me.respawn
        ? 'Respawning in ' + me.respawn + 's'
        : '',
  )
  boost.style.setProperty('--fill', 100 - me.cooldown / 30 + '%')
  boost.textContent = me.cooldown
    ? 'BOOST ' + (Math.ceil(me.cooldown / 100) / 10).toFixed(1) + 's'
    : 'SPACE · BOOST'
  state.flags.forEach((f, i) => {
    $('#s' + i).textContent = state.scores[i]
    $('#f' + i).textContent = f.carrier ? 'STOLEN' : f.drop ? 'DROPPED' : 'HOME'
  })
  for (const [pid, s] of sprites)
    if (!state.players.some((p) => p.id === pid)) {
      s.label.remove()
      sprites.delete(pid)
    }
  for (const p of state.players) {
    if (!sprites.has(p.id)) {
      const label = document.createElement('span')
      label.textContent = p.name + (p.id === id ? ' (you)' : '')
      label.style.color = colors[p.team]
      $('#labels').append(label)
      sprites.set(p.id, { ...p, label, trail: [] })
    }
    const s = sprites.get(p.id)
    if (p.hp < s.hp || p.points > s.points)
      sparks.push({ x: p.x, y: p.y, c: colors[p.team], start: performance.now() })
    if (!s.hp && p.hp) Object.assign(s, { x: p.x, y: p.y, angle: p.angle, trail: [] })
    s.hp = p.hp
    s.points = p.points
    s.label.hidden = !p.hp
  }
  const rows = [...state.players]
    .sort((a, b) => b.points - a.points)
    .map((p) => [
      p.team,
      p.name + (p.id === id ? ' (you)' : ''),
      p.captures,
      p.returns,
      p.kills,
      p.points,
    ])
  const stamp = JSON.stringify(rows)
  if (stamp === board) return
  board = stamp
  const body = $('tbody')
  body.replaceChildren()
  for (const [team, ...fields] of rows) {
    const row = body.insertRow()
    row.style.color = colors[team]
    for (const value of fields) row.insertCell().textContent = value
  }
}
form.onsubmit = (e) => {
  e.preventDefault()
  form.hidden = true
  source =
    voiceChat.openMatch?.($('input').value) ??
    new EventSource('/join?name=' + encodeURIComponent($('input').value))
  voiceChat.attach(source)
  source.addEventListener('ready', (e) => {
    const data = JSON.parse(e.data)
    key = data.key
    id = data.id
    voiceChat.connect(key, id, sprites)
    sky = background(data.bases, data.rocks)
    for (const s of sprites.values()) s.label.remove()
    sprites.clear()
    state = { players: [], bullets: [], flags: [] }
    $('.actions').hidden = $('table').hidden = false
    previous = ''
  })
  source.addEventListener('full', () => {
    source.close()
    message('Arena full. Reload when a spot opens.')
  })
  source.onerror = () => {
    voiceChat.disconnect()
    key = null
    message('Reconnecting...')
  }
  source.onmessage = (e) => {
    state = JSON.parse(e.data)
    update()
  }
}
function steer(e) {
  const r = canvas.getBoundingClientRect()
  target = [((e.clientX - r.left) * 1440) / r.width, ((e.clientY - r.top) * 810) / r.height]
}
canvas.onpointerdown = (e) => {
  canvas.setPointerCapture(e.pointerId)
  steer(e)
}
canvas.onpointermove = (e) => {
  if (e.buttons) steer(e)
}
canvas.onlostpointercapture = () => (target = null)
fire.onpointerdown = (e) => {
  fire.setPointerCapture(e.pointerId)
  trigger = tap = true
}
fire.onlostpointercapture = () => (trigger = false)
boost.onclick = () => {
  boostRequest = true
  boost.blur()
}
window.onblur = () => {
  keys.clear()
  target = null
  boostRequest = trigger = tap = false
}
window.onkeydown = (e) => {
  if (!key) return
  if (e.code === 'Space') {
    e.preventDefault()
    if (!e.repeat) boostRequest = true
    return
  }
  if (e.code === 'KeyF' && !e.repeat) tap = true
  if (e.key.startsWith('Arrow')) e.preventDefault()
  keys.add(e.key.toLowerCase())
}
window.onkeyup = (e) => keys.delete(e.key.toLowerCase())
const down = (a, b) => Number(keys.has(a) || keys.has(b))
let previous = '',
  sent = 0,
  busy = false
setInterval(async () => {
  if (!key || busy) return
  const x = down('d', 'arrowright') - down('a', 'arrowleft'),
    y = down('s', 'arrowdown') - down('w', 'arrowup')
  const turn = Number(keys.has('e')) - Number(keys.has('q'))
  const shooting = tap || trigger || keys.has('f')
  const input = target
    ? 'aim=1&x=' + Math.round(target[0]) + '&y=' + Math.round(target[1])
    : 'x=' + x + '&y=' + y + '&turn=' + turn
  const path = '/move?' + input + (boostRequest ? '&boost=1' : '') + (shooting ? '&fire=1' : '')
  boostRequest = tap = false
  if (path === previous && (!(target || x || y || turn || shooting) || Date.now() - sent < 150))
    return
  busy = true
  try {
    if (source.move) source.move(path)
    else await fetch(path, { method: 'POST', headers: { 'x-player': key } })
    previous = path
    sent = Date.now()
  } catch {
    previous = ''
  } finally {
    busy = false
  }
}, 30)
