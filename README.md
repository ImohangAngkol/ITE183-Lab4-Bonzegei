# Bonzegei | Capture the Flag

**ITE183 Lab 4 · In-Browser Graphics & Multiplayer Loop**

A 3D space capture-the-flag game built with Three.js. Up to eight pilots split into Cyan and Rose, fly through an asteroid field, steal the opposing flag and bring it home. **The first team to three captures wins.**

![Flying toward the Rose flag through the asteroid field](docs/screenshots/gameplay.png)

## Features

- 3D flight with a chase camera, mouse aim, boost and barrel rolls
- A 10800 × 6075 × 2250 arena with drifting asteroids, some of which can be shot apart
- LAN, Radmin VPN and invite-link online play
- Voice chat with team and all channels
- Minimap, leaderboard, and separate music, movement and effects volume

## Screenshots

| Title screen | Menu |
| --- | --- |
| ![Title screen](docs/screenshots/title.png) | ![Pause menu](docs/screenshots/menu.png) |
| **Settings** | **Controls** |
| ![Sound and voice settings](docs/screenshots/settings.png) | ![Controls page](docs/screenshots/controls.png) |
| **Credits** | |
| ![Credits page](docs/screenshots/credits.png) | |

## Quick start

You need [Node.js](https://nodejs.org/) 22 or newer on the host and a desktop browser with WebGL, a mouse and a keyboard. Touch controls are not supported. LAN play needs no packages.

1. On Windows, double-click [Start.cmd](Start.cmd). Otherwise run `npm start` in the project folder.
2. Keep the terminal open and visit [http://localhost:8183/](http://localhost:8183/).
3. Enter a call sign and select **Enter lobby**. Create a game or pick one from the list. Each game holds up to eight pilots, up to eight games can run at once, and empty games close. To leave, press Esc and choose **Leave game**.
4. Click the arena to capture the mouse.

Press Ctrl+C in the terminal to stop the server.

### Invite classmates on a local network

| Playing on | How to join |
| --- | --- |
| One laptop | Open the local link in two browser windows and join with different names. |
| Same router | Share the LAN link printed by the host's server. |
| Radmin VPN | Join the same VPN network, then open `http://<host-ip>:8183/` using the host's Radmin IPv4 address. |

Use a trusted network. LAN play uses plain HTTP and has no login system.

## Online match

The host needs Node.js 22+, npm and `cloudflared` (in PATH or in `%LOCALAPPDATA%\Bonzegei`).

- **Windows:** double-click [Host-Online.cmd](Host-Online.cmd). It installs the one dependency on first run.
- **Other systems:** run `npm ci`, then `npm run host`.

Share the full HTTPS link, including the `#` code, only with invited players. Everyone, including the host, joins through that link, and guests need only a browser. This is a separate match from the LAN one. Keep the window open; Ctrl+C stops sharing. Each launch creates a new invite.

## Controls

| Input | Action |
| --- | --- |
| W A S D or arrow keys | Fly |
| Mouse | Aim |
| Left click (hold) | Fire |
| Space (while moving) | Boost |
| Q / E | Barrel roll |
| V | Talk |
| B | Switch team / all voice |
| Tab | Show or hide scores |
| Esc | Open the menu, or go back |

## Rules

- **Capture:** fly over the enemy flag, then return to your base ring **while your own flag is home**.
- **Combat:** three hits tag a pilot. Friendly fire is off.
- **Respawn:** tagged pilots return after 5 seconds with a 1.5-second shield, which ends early if they fire or steal a flag.
- **Dropped flags:** a flag stays where its carrier was tagged or disconnected. Defenders touch it to return it, or it returns by itself after 10 seconds.
- **Carrying a flag:** you fly 20% slower with a narrower field of view.
- **Boost:** lasts 1.2 seconds, then recharges for 15 seconds. The gauge at the bottom left shows its level.
- **Asteroids:** they block ships and shots. Small ones break after two hits and return after at least 20 seconds.

| Action | Pilot points | Team captures |
| --- | ---: | ---: |
| Capture the enemy flag | +100 | +1 |
| Return your team's dropped flag | +40 | 0 |
| Tag an opponent | +25 | 0 |

Only captures decide the winning team. A new round, with scores reset, begins five seconds after a win.

## Voice chat

Press **V** or select the mic button (top right) and allow microphone access. You join voice the first time you do this, so do it once to start hearing others. **B** switches between **Team** and **All**; opponents must both choose **All** to talk. Choose hold-to-talk or on/off under **Esc → Settings**. Headphones help avoid echo.

Online matches work directly from the invite link. On a LAN or Radmin network, browsers block the microphone on plain HTTP network addresses, so:

- **Host:** play at [localhost:8183](http://localhost:8183/).
- **Guests:** install Node.js 22+, extract the game ZIP, open **Join-Voice.cmd** and enter the host's IPv4 address. On macOS or Linux, run `node server/guest.js HOST_IP`. Then open [127.0.0.1:8184](http://127.0.0.1:8184/) and close any other game tab.

Audio travels between browsers over WebRTC, and peers can learn each other's network addresses. Online matches use Cloudflare STUN; LAN matches use none. There is no TURN relay, so some networks, VPNs or firewalls may block voice.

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
  assets/    models, audio, skybox, control icons
  vendor/    Three.js
server/
  server.js         LAN server
  online-server.js  online server (host-online.js starts it)
  guest.js          voice proxy for LAN guests
  game/             rules, movement, arena layout
tests/       rule and server checks
docs/        screenshots
*.cmd        Windows launchers
```

## How the multiplayer loop works

1. [input.js](public/js/input.js) reads keyboard and mouse input. Each browser moves its own ship immediately, and [control-sender.js](public/js/net/control-sender.js) sends the controls and position to the host.
2. [match.js](server/game/match.js) runs at 30 ticks per second. It rejects impossible position jumps and decides shots, flags and scores.
3. The host broadcasts the match state to every browser: Server-Sent Events on LAN, WebSockets online.
4. Each browser smooths other ships between updates and draws the arena with Three.js.

## Tests

| Command | What it checks |
| --- | --- |
| `npm test` | Game rules: flags, scoring, combat, cover, respawns and resets. No server needed. |
| `npm run test:server` | Two clients join, move, compare state and disconnect. Start the server first and close all game tabs. |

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

Title and lobby music: [Ambient Sound, Space Ambient](https://pixabay.com/music/ambient-space-ambient-638873/) by [Sub_Clair](https://pixabay.com/users/sub_clair-55456531/). Match music: [Ambient soundscapes 002 (space atmosphere)](https://pixabay.com/sound-effects/film-special-effects-ambient-soundscapes-002-space-atmosphere-303241/) by [AudioPapkin](https://pixabay.com/users/audiopapkin-14728698/). Movement sound: [Space rumble](https://pixabay.com/sound-effects/film-special-effects-space-rumble-29970/) by [devy32](https://pixabay.com/users/freesound_community-46691455/). Both are looped with a crossfade.
