// Starts the online server and opens a Cloudflare tunnel with an invite link.
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

const localExe = join(process.env.LOCALAPPDATA || '.', 'Bonzegei', 'cloudflared.exe')
const cloudflared = existsSync(localExe) ? localExe : 'cloudflared'

let game
let tunnel
let closing = false

function close() {
  if (closing) return
  closing = true
  tunnel?.kill()
  game?.kill()
}

// If either process stops, stop the other.
function watch(child) {
  child.on('error', (error) => {
    console.error(error.message)
    close()
  })
  child.on('exit', close)
}

function openTunnel(inviteCode) {
  console.log('Creating your temporary HTTPS invite...')
  tunnel = spawn(cloudflared, [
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

  let url
  let shown = false
  tunnel.stderr.on('data', (data) => {
    const line = data.toString()
    url = line.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/)?.[0] ?? url
    if (!shown && url && line.includes('Registered tunnel connection')) {
      shown = true
      console.log(
        `Copy the full link for all players, including yourself:\n\n${url}#${inviteCode}\n\n` +
          'Keep this window open. Press Ctrl+C to stop sharing.',
      )
    }
    if (!shown && /ERR |failed to request/i.test(line)) console.error(line)
  })
}

process.on('SIGINT', close)
process.on('SIGTERM', close)

game = spawn(process.execPath, ['online-server.js'], {
  cwd: import.meta.dirname,
  stdio: ['ignore', 'pipe', 'inherit'],
})
watch(game)
game.stdout.once('data', (data) => {
  const inviteCode = data.toString().trim().split('#')[1]
  if (!inviteCode) return close()
  openTunnel(inviteCode)
})
