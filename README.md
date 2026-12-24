# Bonzegei | Capture the Flag

**ITE183 Lab 4 · In-Browser Graphics & Multiplayer Loop**

Cyan launches from the left, Rose from the right. Up to eight pilots compete in a 1440 × 810 WebGL arena. Steal the opposing flag, dodge incoming fire, and bring it back to your base. **The first team to three captures wins.**

![Cyan firing across the center lane toward Rose, with both flags at home](arena-check.png)

## Start a match

Only the host needs [Node.js](https://nodejs.org/) 22 or newer. Everyone needs a WebGL-enabled browser. There are no packages to install.

1. On Windows, double-click [Start.cmd](Bonzegei-Lab4/Start.cmd). Alternatively, run the following command from the repository root.

   ```sh
   node Bonzegei-Lab4/server.js
   ```

2. Keep the terminal open and visit [http://localhost:8183/](http://localhost:8183/).
3. Enter a call sign and select **Join a team**. The server assigns new pilots to the smaller team, with Cyan taking the first pilot.

Already inside the game folder? Run `node server.js` there. Press Ctrl+C in the host terminal to stop the server.

### Invite classmates

| Playing on | How to join |
| --- | --- |
| One laptop | Open the local link in two browser windows. Join with different names and click a window to control its ship. |
| Same router | Share the LAN link printed for the host's active Wi-Fi or Ethernet adapter. |
| Radmin VPN | Join the same VPN network. Replace `<host-ip>` in `http://<host-ip>:8183/` with the host's Radmin IPv4 address. |

Use a trusted network. The game uses HTTP and has no login system. Each laptop's `localhost` points to itself, so share the host's network address with other players.

## Controls

| Action | Keyboard | Mouse or touch |
| --- | --- | --- |
| Fly | WASD or arrow keys | Hold and drag to steer through 360° |
| Curve left or right | Hold Q or E | Drag around the ship |
| Shoot forward | Hold F | Hold **Fire** |
| Boost while moving | Space | Tap **Boost** |

Boost lasts 0.3 seconds and recharges in 3 seconds. Six asteroids block both ships and shots. Friendly fire is off.

## Captures and scoring

Fly over the enemy flag to pick it up. Enter your team's base ring **while your own flag is home** to score. If both teams are carrying flags, protect your carrier while a teammate recovers yours.

| Action | Pilot points | Team captures |
| --- | ---: | ---: |
| Capture the enemy flag | +100 | +1 |
| Touch your team's dropped flag to return it | +40 | 0 |
| Land the third hit on an opponent | +25 | 0 |

The leaderboard ranks pilots by points. Only captures decide the winning team. Both scores reset when the next round begins five seconds after a win.

- **Dropped flags** stay where the carrier was tagged or disconnected. Attackers can pick them up again. After 10 seconds, an unattended flag returns home automatically for no points.
- **Tagged pilots** respawn after 3 seconds with full health. Their shield lasts 1.5 seconds and ends early if they fire or steal a flag.
- **Rejoining** creates a new pilot with zero personal points.

## How the multiplayer loop works

1. [game.js](Bonzegei-Lab4/game.js) reads keyboard and pointer input and sends controls to `POST /move`.
2. [match.js](Bonzegei-Lab4/match.js) updates movement, collisions, shots, flags and scores on the host at 30 ticks per second.
3. [server.js](Bonzegei-Lab4/server.js) broadcasts the same match state to every connected browser through Server-Sent Events on `GET /join`.
4. Each browser smooths ship movement between updates and renders the arena with WebGL using `requestAnimationFrame`. [index.html](Bonzegei-Lab4/index.html) displays the team scores, pilot rankings and controls.

## Verify the game

Run these commands from the repository root.

| Command | What it checks |
| --- | --- |
| `node Bonzegei-Lab4/rules.test.js` | Flag recovery, scoring, combat, cover, respawns and round resets. Runs without a server. |
| `node Bonzegei-Lab4/test.js` | Two clients join, move, compare their shared state and disconnect. Start the server on port 8183 and close all game tabs first. |

For a quick visual demo, join from two windows. Fly Cyan straight across the center lane, pick up the Rose flag and return to the left ring. Both windows should show **Cyan 1–0 Rose** and **100 points** for the Cyan pilot.

## Troubleshooting

| Symptom | What to try |
| --- | --- |
| `EADDRINUSE` | Check the local game link. A server may already be running on port 8183. |
| `ERR_SSL_PROTOCOL_ERROR` | Paste the complete address starting with `http://` and ending in `:8183/`. |
| A classmate's connection times out | Confirm both laptops share the same LAN or VPN and double-check the host address and port. |
| An older game version appears | Restart the host server after updating the files, then press Ctrl+F5 in each browser. |
