# Bonzegei | Crystal Rush

**ITE183 Lab 4 · In-Browser Graphics & Multiplayer Loop**

Race up to seven other pilots through a shared WebGL arena. Fly through gold crystals to score one point each. The first pilot to reach **10 points** wins. After four seconds, the scores reset and a new round begins.

## Start the game

The host needs [Node.js](https://nodejs.org/) 22 or newer. Everyone needs a WebGL-enabled browser. There are no npm packages to install.

On Windows, open the [Bonzegei-Lab4](Bonzegei-Lab4/) folder and double-click **Start.cmd**. You can also run this command from the repository root on any supported platform.

```sh
node Bonzegei-Lab4/server.js
```

Keep the terminal open. Visit [http://localhost:8183](http://localhost:8183/), enter a pilot name, and select **Join game**. Press Ctrl+C in the server terminal to stop hosting.

## Play together

Only one person needs to run the server. Each player opens the game in their own browser and chooses a distinct name.

| Setup | How to join |
| --- | --- |
| One computer | Open the local link in two windows. Click a window to control its pilot. |
| Same router | Use the LAN link printed in the host terminal that matches the host's Wi-Fi or Ethernet adapter. |
| Radmin VPN | Join the same VPN network and open `http://<host-radmin-ip>:8183/`. Replace the placeholder with the host's Radmin IPv4 address. |

Use a trusted network. The server listens on all IPv4 interfaces and has no login system. Keep the **http://** prefix and port **8183** when sharing the link. Each laptop's `localhost` points to itself.

### Controls

| Input | Action |
| --- | --- |
| W A S D or arrow keys | Move in the pressed direction. Combine two keys to fly diagonally. |
| Mouse or touch | Press and hold in the arena to steer toward the pointer. Release to stop steering. |

## How the multiplayer loop works

1. [game.js](Bonzegei-Lab4/game.js) opens a Server-Sent Events stream at `/join` and sends movement directions to `/move` using HTTP POST.
2. [server.js](Bonzegei-Lab4/server.js) updates positions 30 times per second, checks crystal pickups, awards points, and decides when a round ends.
3. The server broadcasts player positions, scores, crystals, and the winner to all connected browsers.
4. Each browser draws the arena with WebGL shaders using `requestAnimationFrame`. The [HTML interface](Bonzegei-Lab4/index.html) displays names, scores, and round results.

## Verify multiplayer

Start the server and close any game tabs so the arena is empty. In a second terminal at the repository root, run the [two-client test](Bonzegei-Lab4/test.js).

```sh
node Bonzegei-Lab4/test.js
```

A successful run prints `PASS join, shared movement, identical state and disconnect`. To check rendering and scoring, join from two windows, collect a crystal, and confirm both scoreboards update.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| `EADDRINUSE` | Port 8183 is occupied. Try the local link before starting another server. |
| `ERR_SSL_PROTOCOL_ERROR` | Paste the full address starting with `http://`. The game serves plain HTTP. |
| Connection times out | Confirm the host is running, both devices share a network, and the address ends in `:8183/`. |
| WebGL unavailable | Enable hardware acceleration in the browser and restart it. |

## Boost and scoring

Press Space or tap Boost while steering for a 0.3-second burst of speed. The meter recharges in three seconds. Gold sparks mark pickups and the scoreboard ranks pilots by points.

Hold and drag anywhere in the arena for 360-degree steering. Hold Q or E to fly in a continuous left or right curve. Release to brake.
