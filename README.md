# Sunset Rally

A 3D table tennis game for a solo player, two people on one device, or two browsers in a shared online room. Built with Three.js, Vite and Node.js. The scene, sounds and artwork are generated locally. No external asset service or account is needed.

## Play

Choose **Play vs CPU** to start. Use the mouse or arrow keys to aim the yellow marker. Hold **Space** to charge and release to serve. On the return, release when the ball reaches your paddle. Clean timing gives the shot a speed bonus. The first player to five wins and the serve changes every two points.

- The marker shows where your shot will land. The white lines count. A red X warns of a wide, long or net shot. Release there and your opponent wins the point, even on a serve. A softer shot can clear the net on a short target.
- Aim for opposite corners to make the CPU reach. Normal and Hard punish shots down the middle with deeper, faster returns. The timing window shrinks during long rallies. Easy keeps a wider window.
- **Time the return.** The white ring closes around the gold circle where the ball will meet your paddle. Release when they line up. The power bar shows charge separately. A short message tells you how many milliseconds early or late you were. Online results use the server's timing with latency compensation. With motion off, the circle stays still and flashes gold at contact.
- **Play by touch.** Start at the hand icon below the paddle. Drag left or right to aim and slide toward the net to hit deeper. Lift to swing. This keeps your thumb away from the ball and the timing ring. You can also press the far half directly in solo and online play. The landing marker sits above your finger.
- For two devices, choose **Multiplayer → Create room**. Send the link or six-character code to your friend. Both players see their own paddle in red at the near end.
- For one device, select **Same device**. The near player uses the mouse and Space. The far player aims with A and D, uses Q for shorter shots and E for deeper shots, holds W to charge and releases W to swing. On touchscreens each player uses their own half. The far player drags above the far paddle.
- Escape pauses offline play. Online play keeps running while the leave prompt is open.
- Difficulty and your best rally are saved in the current browser.

## Arcade play

Pick a court with the arrows in the lower-right corner. Select **Classic** to switch rules before a solo, same-device or hosted match. The host chooses both the rules and the court for online play.

- **Spin and power** are independent. Flick the pointer sideways in the last fraction of a second to bend the shot, or use a lateral aim key. Charge for 0.78 seconds for full power. After 1.02 seconds the marker drifts. A perfect return ignites the ball. Three consecutive perfect returns by one player in a rally fire a Supernova automatically.
- **Multi-ball** splits the first return into three playable balls. Track the gold ring and release for each ball. The first miss ends the point. **Tiny paddles** shrinks the paddles and tightens the timing window. **Chaos** combines both rules.
- **Sudden death** dims the court at 4–4. The match ends with a skippable slow-motion replay. The motion setting also controls this replay.
- **Boss Tour** has five selectable CPU rivals. Each uses a different play style on their home court with Classic rules. Orbit Station has a floating shot arc. A win marks the boss beaten and offers the next opponent.
- **Daily** opens daily goals, records and gear. Goals rotate at 00:00 UTC. A perfect return unlocks the fireball, completing any daily goal earns the rainbow trail, and beating a boss unlocks the golden paddle. Select earned gear to equip it. Speed is the average horizontal shot speed in arcade units scaled to km/h.
- **Rivalries** track results for each pair of browsers. Use the four reaction buttons or number keys 1–4 between points online. Shared-device records belong to P1.

Progress, loadout, and a random player identifier live in local browser storage. Clearing site data or switching profiles resets this browser's progress. The server uses a hash of the two IDs to associate new rooms with the same rivalry. It keeps no player database.

## Run locally

Use Node.js 22.12 or newer. Run `npm ci` and `npm run dev` to develop. For production, use `npm run build` followed by `npm start`. The production server defaults to http://127.0.0.1:8080 and serves WebSockets at /play. Set BIND and PORT to change the listening address. Set PUBLIC_HOST only behind HTTPS with the original Host header preserved.

The menu works while Three.js loads in the background. The production build precompresses larger text assets with Brotli and gzip. Browsers can revalidate the page and reuse unchanged files with hashed names.

## Verify

Run `npm test` for match rules, physics and asset delivery. Install the Playwright Chromium runtime with `npx playwright install chromium` if needed. Set TARGET to test an existing deployed site.

- Run `npm run build && npm run test:startup` to check the menu during a delayed renderer download, early Play clicks, saved courts, portrait resizing and invite recovery after a failed download.
- Run `npm run test:touch` after building to check thumb clearance, precise release timing and deep corner shots in portrait and landscape. It uses Chromium touch emulation and advances the offline game clock.
- Run `npm run test:browser` for browser controls and an online rally in two browser contexts.
- Run `node tests/arcade-browser.js` to verify the boss and progress menus, reactions, room code, synced venue and a three-ball rally.

## Hosting

The Dockerfile builds a non-root runtime with the bundled client and the WebSocket server. Readiness is at /readyz. The online service stores rooms in one process and has no database. Restarting ends active rooms. Visitors can open this public site without an account. Unlisted room links let anyone who has the code join an available seat.

For a longer two-browser check set `FULL_MATCH=1` when running `npm run test:browser`. This also plays to five points, agrees to a rematch, checks the reset and verifies a guest serve, net fault and long shot with mirrored scores.
