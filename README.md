# Bonzegei | Capture the Flag

**ITE183 Lab 4 · In-Browser Graphics & Multiplayer Loop**

Up to eight pilots compete in a 1440 × 810 WebGL arena. New pilots join the smaller team. Cyan defends the left base and Rose defends the right. The first team to capture three flags wins. A new round begins five seconds later.

## Start playing

The host needs Node.js 22 or newer. No package installation is required.

- On Windows, double-click Start.cmd in the Bonzegei-Lab4 folder.
- From the repository root, run `node Bonzegei-Lab4/server.js`. If you are already inside the game folder, run `node server.js`.
- Keep the host terminal open. Visit [the local game](http://localhost:8183/), enter a name and join. Open a second window to try both teams.
- Other players on the same trusted network can use the LAN link printed by the host for the correct adapter. For Radmin VPN, join the same network and use `http://<host-radmin-ip>:8183/`. The game uses HTTP and has no login system. Only the host runs Node.js.

## Score and defend

Fly over the opposing flag to take it. Bring it inside your team's base ring while your own flag is home. A carrier who gets tagged or disconnects drops the flag. Touch your dropped flag to return it, or protect it for 10 seconds until it returns automatically. Attackers can pick it up again before then.

| Action | Personal points | Team captures |
| --- | ---: | ---: |
| Capture the opposing flag | 100 | 1 |
| Return your dropped flag | 40 | 0 |
| Tag an opponent with the third hit | 25 | 0 |

Personal points rank pilots on the scoreboard. Only captures count toward the team win. Scores reset each round. Rejoining creates a new pilot.

## Controls

| Input | Action |
| --- | --- |
| WASD or arrows | Move and face that direction |
| Hold and drag | Steer through 360 degrees toward the pointer |
| Q / E | Curve left or right |
| F or Fire | Shoot forward. Hold for repeated fire |
| Space or Boost | Speed up for 0.3 seconds while moving. Recharges in 3 seconds |

Asteroids block ships and shots. Teammates are immune to friendly fire. Three hits cause a three-second respawn. The spawn shield lasts 1.5 seconds or until you fire or steal a flag.

## Game loop and tests

The browser draws ships, flags, trails and projectiles with WebGL on each animation frame. It sends controls via HTTP POST. The Node.js server runs match.js at 30 ticks per second and broadcasts shared state using Server-Sent Events.

Run these commands from the game folder.

- `node rules.test.js` checks scoring, flag recovery, combat, collision, respawn and round resets without a server.
- `node test.js` checks two clients joining, moving, receiving the same game state and disconnecting. Run it with an empty server on port 8183.

If the port is already in use, check the local game link before starting another server. If the browser reports an SSL error, enter the full HTTP address. Refresh all game tabs after updating the server.
