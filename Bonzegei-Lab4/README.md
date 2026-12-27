# Bonzegei | Capture the Flag

**ITE183 Lab 4 · In-Browser Graphics & Multiplayer Loop**

Cyan launches from the left, Rose from the right. Up to eight pilots compete in a 10800 × 6075 3D Three.js arena. Steal the opposing flag, dodge incoming fire, and bring it back to your base. **The first team to three captures wins.**

![Cyan firing across the center lane toward Rose, with both flags at home](docs/arena-check.png)

## One-link online match

On Windows, the host needs Node.js 22+, npm and cloudflared in PATH or the local Bonzegei app folder. Run **Host-Online.cmd** in the project folder and keep the window open. This starts a separate online arena. Share the full HTTPS link including the # code only with invited players. Everyone, including the host, joins that same link. Guests need only a browser. Press Ctrl+C in the launcher to stop sharing. Each launch creates a new invite.

Choose **Team** or **All** below the arena, select **Enable mic**, grant microphone access and hold **V** to speak. Two opponents must both choose **All**. The online match uses WebSockets through a Cloudflare Quick Tunnel for gameplay and voice setup. Voice travels between browsers using WebRTC with Cloudflare STUN for address discovery. Peers can learn each other's network addresses. No TURN audio relay is configured, so some networks may block voice. The local launcher instructions below apply only to LAN and Radmin games.

## Start a local match

For gameplay without voice, only the host needs [Node.js](https://nodejs.org/) 22 or newer. Everyone needs a WebGL-enabled browser. There are no packages to install.

1. On Windows, double-click [Start.cmd](Start.cmd). Alternatively, run the following command from the project folder.

   ```sh
   node server/server.js
   ```

2. Keep the terminal open and visit [http://localhost:8183/](http://localhost:8183/).
3. Enter a call sign and select **Join a team**. The server assigns new pilots to the smaller team, with Cyan taking the first pilot.

Press Ctrl+C in the host terminal to stop the server.

### Invite classmates

| Playing on  | How to join                                                                                                     |
| ----------- | --------------------------------------------------------------------------------------------------------------- |
| One laptop  | Open the local link in two browser windows. Join with different names and click a window to control its ship.   |
| Same router | Share the LAN link printed for the host's active Wi-Fi or Ethernet adapter.                                     |
| Radmin VPN  | Join the same VPN network. Replace `<host-ip>` in `http://<host-ip>:8183/` with the host's Radmin IPv4 address. |

Use a trusted network. The game uses HTTP and has no login system. Each laptop's `localhost` points to itself, so share the host's network address with other players.

## Local network voice chat

The host and any guest who wants voice need Node.js 22 or newer. Other players can keep using the ordinary LAN or Radmin link. Use headphones to avoid echo.

1. **Host** — Start one match as above and open [localhost:8183](http://localhost:8183/) on the host laptop.
2. **Voice guests** — Connect to the same trusted LAN or Radmin VPN. Extract the game ZIP on your laptop. Open **Join-Voice.cmd**, enter only the host's IPv4 address (no prefix or port), and keep the window open. On macOS or Linux, run `node server/guest.js HOST_IP` from the project folder with the host address in place of HOST_IP.
3. **Voice guests** — Open [127.0.0.1:8184](http://127.0.0.1:8184/) in Chrome or Edge. Close any previous game tab to avoid joining twice. The guest launcher connects to the host's existing match on port 8183.
4. **Everyone** — Join the game. Below the arena, choose **Team** (default, same team only) or **All** (both teams). Select **Enable mic** and allow microphone access. Only players who enable voice in the same channel hear each other.
5. Hold **V** or the talk button while speaking. Release to mute. The speaker marker appears next to a pilot's name when voice activity is detected. Use **Mute** beside a pilot to silence them locally.

Switching channels leaves the previous channel. Select **Enable mic** again to join the new one. **Leave voice** releases the microphone. If two pilots are on opposite teams, both should choose **All** to talk.

### Voice troubleshooting

- Plain HTTP on a remote network address cannot request microphone access. Use the local links above. The guest launcher serves the bundled game files on your own computer and forwards match data and voice signaling to the host.
- **0/0 connected** means no other pilots are in your voice channel. If the browser blocks playback, select **Play audio**.
- Audio travels directly between browsers over WebRTC. The game server relays connection information and does not record audio. No external STUN or TURN servers are configured. A VPN or firewall can block direct audio even when gameplay works.
- Use only trusted peers and networks. The host serves game traffic and signaling over HTTP. Closing the guest launcher disconnects that laptop from the match.

## Project layout

```text
public/
  index.html
  css/       base, in-game HUD, full screens
  js/
    main.js  browser entry point
    shared/  constants used by both browser and server
    net/     match connection and control sending
    render/  3D scene, ships, effects
    ui/      HUD, scoreboard, minimap, menu
    voice/   WebRTC voice chat
  assets/    skybox
  vendor/    Three.js
server/
  server.js         LAN server
  online-server.js  online server (host-online.js starts it)
  guest.js          voice proxy for LAN guests
  game/             rules, movement, arena layout
tests/       rule and server checks
docs/        screenshot
*.cmd        Windows launchers
```

## Controls

Click the arena to capture the mouse, move to aim and click to fire. WASD flies, Space boosts and Q/E barrel roll. V talks (hold or on/off, chosen in settings), B switches team/all voice, Tab shows scores and Esc opens settings.

Boost lasts 0.3 seconds and recharges in 3 seconds. Six asteroids block both ships and shots. Friendly fire is off.

## Captures and scoring

Fly over the enemy flag to pick it up. Enter your team's base ring **while your own flag is home** to score. If both teams are carrying flags, protect your carrier while a teammate recovers yours.

| Action                                      | Pilot points | Team captures |
| ------------------------------------------- | -----------: | ------------: |
| Capture the enemy flag                      |         +100 |            +1 |
| Touch your team's dropped flag to return it |          +40 |             0 |
| Land the third hit on an opponent           |          +25 |             0 |

The leaderboard ranks pilots by points. Only captures decide the winning team. Both scores reset when the next round begins five seconds after a win.

- **Dropped flags** stay where the carrier was tagged or disconnected. Attackers can pick them up again. After 10 seconds, an unattended flag returns home automatically for no points.
- **Tagged pilots** respawn after 3 seconds with full health. Their shield lasts 1.5 seconds and ends early if they fire or steal a flag.
- **Rejoining** creates a new pilot with zero personal points.

## How the multiplayer loop works

1. [input.js](public/js/input.js) reads keyboard and pointer input and [control-sender.js](public/js/net/control-sender.js) sends controls to `POST /move`.
2. [match.js](server/game/match.js) updates movement, collisions, shots, flags and scores on the host at 30 ticks per second.
3. [server.js](server/server.js) broadcasts the same match state to every connected browser through Server-Sent Events on `GET /join`.
4. Each browser smooths ship movement between updates and renders the 3D arena with Three.js (on WebGL) using `requestAnimationFrame`. [The HUD](public/js/ui/hud.js) displays the team scores, pilot rankings and controls.

## Verify the game

Run these commands from the project folder.

| Command               | What it checks                                                                                                                  |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `npm test`            | Flag recovery, scoring, combat, cover, respawns and round resets. Runs without a server.                                        |
| `npm run test:server` | Two clients join, move, compare their shared state and disconnect. Start the server on port 8183 and close all game tabs first. |

For a quick visual demo, join from two windows. Fly Cyan straight across the center lane, pick up the Rose flag and return to the left ring. Both windows should show **Cyan 1–0 Rose** and **100 points** for the Cyan pilot.

## Troubleshooting

| Symptom                            | What to try                                                                                |
| ---------------------------------- | ------------------------------------------------------------------------------------------ |
| `EADDRINUSE`                       | Check the local game link. A server may already be running on port 8183.                   |
| `ERR_SSL_PROTOCOL_ERROR`           | Paste the complete address starting with `http://` and ending in `:8183/`.                 |
| A classmate's connection times out | Confirm both laptops share the same LAN or VPN and double-check the host address and port. |
| An older game version appears      | Restart the host server after updating the files, then press Ctrl+F5 in each browser.      |

## Credits

["FREE - SkyBox Space Nebula"](https://sketchfab.com/3d-models/free-skybox-space-nebula-fa5c19c4f7cc4525a24b99425bd520c8) by [Paul](https://sketchfab.com/paul_paul_paul), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The texture was extracted from the GLB and is shown slightly dimmed.

["Asteroids - Low Poly"](https://sketchfab.com/3d-models/asteroids-low-poly-791ccef91d3f46dd97997604fc7364a4) by [Jacobs Development](https://sketchfab.com/Jacobs_Development), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The six meshes are resized and placed individually.

["Pixel Low Poly Spaceship"](https://sketchfab.com/3d-models/pixel-low-poly-spaceship-eaad1ae4bf6a43fd9f3a80400dacbbfd) (Cyan team) and ["Pixel Low Poly Spaceship 3"](https://sketchfab.com/3d-models/pixel-low-poly-spaceship-3-8d54be9049ca4aa99041a0936b8e6db2) (Rose team) by [Tony](https://sketchfab.com/tony_zerobudgetgames), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Both are resized and reoriented.

[Vector Keyboard Controls](https://rhosgfx.itch.io/vector-keyboard-controls) by [RhosGFX](https://rhosgfx.itch.io), released under CC0 1.0.

Music: [Ambient soundscapes 002 (space atmosphere)](https://pixabay.com/sound-effects/film-special-effects-ambient-soundscapes-002-space-atmosphere-303241/) by [AudioPapkin](https://pixabay.com/users/audiopapkin-14728698/). Movement sound: [Space rumble](https://pixabay.com/sound-effects/film-special-effects-space-rumble-29970/) by [devy32](https://pixabay.com/users/freesound_community-46691455/). Both are looped with a crossfade.
