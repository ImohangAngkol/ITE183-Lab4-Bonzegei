# Bonzegei | Crystal Rush

ITE183 Lab 4. Double-click Start.cmd or run node server.js with Node.js 22 or newer. No npm install needed. Keep the terminal open and open http://localhost:8183 in Chrome or Edge. Close the terminal to stop hosting.

Friends on the same trusted Wi-Fi open the printed LAN address matching your Wi-Fi adapter. Alternatively open two windows side by side and join with different names. Keyboard input goes to the focused window.

Steer with WASD, arrows or by holding the pointer. Collect 10 gold crystals first. The next round begins after four seconds.

game.js renders triangles with WebGL shaders each animation frame. Players send direction changes by HTTP POST. server.js moves ships at 30 ticks per second, checks pickups and broadcasts state over Server-Sent Events. Up to eight players share one arena.

With an empty running server, run node test.js in another terminal to check two clients joining, moving, receiving identical state and disconnecting.

Record all members playing together. Arrange a stand-in for anyone unavailable as allowed by the lab. Show both screens updating, a pickup, a win and the next round. Submit the GitHub repository URL and recording link in the two MOLE fields.
Press Space or tap Boost while moving for a 0.3-second burst. Boost recharges in three seconds.

Hold and drag anywhere in the arena for 360-degree steering. Hold Q or E to fly in a continuous left or right curve. Release to brake.
