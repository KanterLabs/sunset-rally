# KanterLabs Arcade

Open the launcher at `/` and choose a game. All three games run without accounts. Each supports CPU matches, shared-device play and online rooms. Crazy Eights supports 1–8 players. Ping Pong and Air Hockey support 1–2. The trophy opens records for this browser. The launcher loads artwork and controls first and leaves the game engines until you choose.

## Cranford Crazy Eights

Open `/crazy-eights/` and choose **Play vs Zeus** or **Multiplayer**. Tap Zeus to give him a little love. For a single player, Zeus is your opponent. Groups of 2–8 can play online or share one device.

- Choose **Pass & play** and select the number of people. Hand over the device while the cards are hidden.
- For online games, create a room and share the invite link or six-character code. Once everyone joins, the host chooses **Deal cards**. The server sends each player only their own cards and public table information. New players cannot join mid-hand.
- At group tables, the gold seat shows whose turn it is. If someone leaves and at least two human players remain, Zeus takes over that hand. The remaining players can vote to play another hand together.

- Two players start with seven cards each. Three to eight players start with five each. Empty your hand to win. Play a raised card matching the active suit or the top rank. Use the arrow keys and Enter, or tap a card. Swipe through longer hands.
- An eight lets you choose the next suit. A jack skips the next player. A two makes the next player draw two and lose their turn. Playing your last card ends the hand immediately.
- If nothing matches, draw one card with **Draw** or D. Play it if possible, otherwise the turn passes. The discard pile recycles under the top card. If nobody can draw or play, the smallest hand wins. A tie for smallest hand ends in a draw.
- The first turn rotates on rematches. Records include wins and best winning streak for this browser, counting Player 1 in pass and play.

## Air Hockey

Open `/air-hockey/`. Pick Easy, Normal or Hard, then **Play vs CPU**. First to seven wins. When both players have six, the next goal decides the match.

- You defend the blue goal on the left in landscape and at the bottom in portrait. Move the mouse or use the arrows. On a touchscreen, drag on your half. Your mallet stays ahead of your thumb.
- Move into the puck to drive it. Hit off center to bank it off the rails. Hold click, touch or Space to charge a slam. Strike when the ring turns gold or release just before contact. The smaller ring tracks the cooldown.
- Choose **Multiplayer → Same device** for two sets of controls. Pink uses WASD and left Shift or a second finger on the opposite half.
- For remote play, **Multiplayer → Create room** gives you a link and a six-character code. Both players see themselves as blue. The server simulates the puck and awards goals. Both players must agree to a rematch. Unused rooms expire after 15 minutes and active rounds after 30 minutes.
- Escape pauses offline games. An online match keeps running while the leave prompt is open.

## Sunset Rally · Ping Pong

Open `/ping-pong/`.

A 3D table tennis game for a solo player, two people on one device, or two browsers in a shared online room. Built with Three.js, Vite and Node.js. The scene, sounds and artwork are generated locally. No external asset service or account is needed.

### Play

Choose **Play vs CPU** to start. Use the mouse or arrow keys to aim the yellow marker. Hold **Space** to charge and release to serve. On the return, release when the ball reaches your paddle. Clean timing gives the shot a speed bonus. The first player to five wins and the serve changes every two points.

- The marker shows where your shot will land. The white lines count. A red X warns of a wide, long or net shot. Release there and your opponent wins the point, even on a serve. A softer shot can clear the net on a short target.
- Aim for opposite corners to make the CPU reach. Normal and Hard punish shots down the middle with deeper, faster returns. The timing window shrinks during long rallies. Easy keeps a wider window.
- **Time the return.** The white ring closes around the gold circle where the ball will meet your paddle. Release when they line up. The power bar shows charge separately. A short message tells you how many milliseconds early or late you were. Online results use the server's timing with latency compensation. With motion off, the circle stays still and flashes gold at contact.
- **Play by touch.** Start at the hand icon below the paddle. Drag left or right to aim and slide toward the net to hit deeper. Lift to swing. This keeps your thumb away from the ball and the timing ring. You can also press the far half directly in solo and online play. The landing marker sits above your finger.
- For two devices, choose **Multiplayer → Create room**. Send the link or six-character code to your friend. Both players see their own paddle in red at the near end.
- For one device, select **Same device**. The near player uses the mouse and Space. The far player aims with A and D, uses Q for shorter shots and E for deeper shots, holds W to charge and releases W to swing. On touchscreens each player uses their own half. The far player drags above the far paddle.
- Escape pauses offline play. Online play keeps running while the leave prompt is open.
- Difficulty and your best rally are saved in the current browser.

### Arcade play

Pick a court with the arrows in the lower-right corner. Select **Classic** to switch rules before a solo, same-device or hosted match. The host chooses both the rules and the court for online play.

- **Spin and power** are independent. Flick the pointer sideways in the last fraction of a second to bend the shot, or use a lateral aim key. Charge for 0.78 seconds for full power. After 1.02 seconds the marker drifts. A perfect return ignites the ball. Three consecutive perfect returns by one player in a rally fire a Supernova automatically.
- **Multi-ball** splits the first return into three playable balls. Track the gold ring and release for each ball. The first miss ends the point. **Tiny paddles** shrinks the paddles and tightens the timing window. **Chaos** combines both rules.
- **Sudden death** dims the court at 4–4. The match ends with a skippable slow-motion replay. The motion setting also controls this replay.
- **Boss Tour** has five selectable CPU rivals. Each uses a different play style on their home court with Classic rules. Orbit Station has a floating shot arc. A win marks the boss beaten and offers the next opponent.
- **Daily** opens daily goals, records and gear. Goals rotate at 00:00 UTC. A perfect return unlocks the fireball, completing any daily goal earns the rainbow trail, and beating a boss unlocks the golden paddle. Select earned gear to equip it. Speed is the average horizontal shot speed in arcade units scaled to km/h.
- **Rivalries** track results for each pair of browsers. Use the four reaction buttons or number keys 1–4 between points online. Shared-device records belong to P1.

Progress, loadout, and a random player identifier live in local browser storage. Clearing site data or switching profiles resets this browser's progress. The server uses a hash of the two IDs to associate new rooms with the same rivalry. It keeps no player database.

## Online play and connection quality

The online badge shows your estimated round-trip time to the game server and rates the connection using latency and jitter. In two-player rooms, hover over the badge with a mouse to check your friend's ping. The game continually adjusts its clock to the server. Ping Pong and Air Hockey adapt rendering resolution when frames are slow, targeting 60 FPS without scaling pointer coordinates or the timing ring.

If a connection drops, leave the tab open. Once the server detects the interruption, it freezes the room and reserves the disconnected seat for 20 seconds. When all players are connected, a three-second countdown precedes play. Start a fresh hold after the countdown. Leaving the room, navigating away, closing the tab or reloading ends your session. The rejoin key stays in memory and is never part of the invitation. Recovery needs all browsers to use the current protocol.

Air Hockey keeps physics at 180 steps per second. The Hz number next to your ping is your target network update rate. Each player starts at 15 Hz. The server adjusts each connection independently between 10, 15, 20, 30 and 60 Hz as latency, jitter and queued traffic change. A slower connection can drop a tier quickly and climbs back gradually. Hits, goals, charge releases and recovery bypass the normal schedule.

Your browser samples movement every animation frame. It keeps the latest target when the socket is busy and predicts up to 200 ms of puck motion. During longer stalls your mallet still follows your finger. The server can replay up to 14 steps of free movement for delayed commands, stopping at collisions and changes of play. Ping Pong previews your swing and ball path immediately. Both games use bounded timing compensation, and only the server confirms hits, points and results. Predictions may adjust as updates arrive.

Current Air Hockey clients negotiate compact binary messages. Ordinary controls take 11 bytes and table updates take 26–61 bytes before transport overhead. Active players bundle clock checks into these messages. Idle or paused clients still check their connection separately. The server continues to support older clients in the same room.

## Run locally

Use Node.js 22.12 or newer. Run `npm ci` and `npm run dev` to develop. For production, use `npm run build` followed by `npm start`. The production server defaults to http://127.0.0.1:8080 and serves Ping Pong at the WebSocket path `/play`, Air Hockey at `/hockey` and Crazy Eights at `/eights`. Set BIND and PORT to change the listening address. Set PUBLIC_HOST only behind HTTPS with the original Host header preserved. Optionally set LEGACY_HOST to serve Ping Pong at the root of the original host. Browser storage stays on the origin where the record was earned.

The menu works while Three.js loads in the background. The production build precompresses larger text assets with Brotli and gzip. Browsers can revalidate the page and reuse unchanged files with hashed names.

## Verify

Run `npm test` for match rules, physics and asset delivery. Install the Playwright Chromium runtime with `npx playwright install chromium` if needed. Set TARGET to the game URL including its trailing slash for Ping Pong tests, or the launcher root for the Air Hockey and Crazy Eights tests.

- Run `npm run build && npm run test:eights` for complete CPU, pass-and-play and online hands, invites, reconnection, rematches and records. Set WEBKIT=1 to run with WebKit. Run `node tests/eights-group.js` for a full eight-player game with separate browser contexts.
- Run `npm run build && npm run test:hockey` for launcher navigation, input and pause, multi-touch, synchronized online play, mirrored scores, rematches and records. The test writes screenshots and a JSON receipt in `test-results/arcade/` or the ARTIFACTS directory.
- Run `npm run test:link` for a two-player Air Hockey traffic check over real WebSockets. Locally it simulates a 24 kbps link in each direction for one player, adding 55 ms each way, jitter and short stalls. Set KBPS and ONE_WAY_MS to vary bandwidth and delay separately. With TARGET set, both players use the ordinary connection unless KBPS is supplied. Byte counts combine both directions and exclude transport headers. Queue times measure waiting in the simulated link. Frames more than 200 ms behind the server exceed the prediction limit.
- Run `npm run build && npm run test:reconnect` with the launcher root as TARGET to exercise jitter, a dropped socket, frozen scores, countdown, resumed play and leaving during recovery in both games.
- Run `npm run build && npm run test:startup` to check the menu during a delayed renderer download, early Play clicks, saved courts, portrait resizing and invite recovery after a failed download.
- Run `npm run test:touch` after building to check thumb clearance, precise release timing and deep corner shots in portrait and landscape. It uses Chromium touch emulation and advances the offline game clock.
- Run `npm run test:browser` for browser controls and an online rally in two browser contexts.
- Run `node tests/arcade-browser.js` to verify the boss and progress menus, reactions, room code, synced venue and a three-ball rally.

## Hosting

The Dockerfile builds a non-root runtime with the bundled client and the WebSocket server. Readiness is at /readyz. The online service stores rooms in one process and has no database. Restarting ends active rooms. Visitors can open this public site without an account. Unlisted room links let anyone who has the code join an available seat.

For a longer two-browser check set `FULL_MATCH=1` when running `npm run test:browser`. This also plays to five points, agrees to a rematch, checks the reset and verifies a guest serve, net fault and long shot with mirrored scores.
