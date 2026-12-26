// Starts share.js and opens a Cloudflare tunnel with an invite link.
const { spawn } = require('node:child_process')
const path = require('node:path')
const fs = require('node:fs')
const local = path.join(process.env.LOCALAPPDATA || '.', 'Bonzegei', 'cloudflared.exe')
const exe = fs.existsSync(local) ? local : 'cloudflared'
let game,
  tunnel,
  closing = false
function close() {
  if (closing) return
  closing = true
  tunnel?.kill()
  game?.kill()
}
process.on('SIGINT', close)
process.on('SIGTERM', close)
function watch(child) {
  child.on('error', (err) => {
    console.error(err.message)
    close()
  })
  child.on('exit', close)
}
game = spawn(process.execPath, ['share.js'], {
  cwd: __dirname,
  stdio: ['ignore', 'pipe', 'inherit'],
})
watch(game)
game.stdout.once('data', (data) => {
  const code = data.toString().trim().split('#')[1]
  if (!code) return close()
  console.log('Creating your temporary HTTPS invite...')
  tunnel = spawn(exe, [
    'tunnel',
    '--no-autoupdate',
    '--edge-ip-version',
    '4',
    '--protocol',
    'http2',
    '--url',
    'http://127.0.0.1:8190',
  ])
  watch(tunnel)
  let url,
    shown = false
  tunnel.stderr.on('data', (data) => {
    const line = data.toString()
    const found = line.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/)
    if (found) url = found[0]
    if (!shown && url && line.includes('Registered tunnel connection')) {
      shown = true
      console.log(
        'Copy the full link for all players, including yourself:\n\n' +
          url +
          '#' +
          code +
          '\n\nKeep this window open. Press Ctrl+C to stop sharing.',
      )
    }
    if (!shown && /ERR |failed to request/i.test(line)) console.error(line)
  })
})
