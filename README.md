# Sunset Rally

A 3D table tennis game for a solo player, two people on one device, or two browsers in a shared online room. Built with Three.js, Vite and Node.js. The scene, sounds and artwork are generated locally. No external asset service or account is needed.

## Play

Choose **Play vs CPU** to start. Use the mouse to aim the yellow marker. Hold **Space** to charge and release to serve. On the return, release when the ball reaches your paddle. Clean timing gives the shot a speed bonus. The first player to five wins and the serve changes every two points.

- A click or touchscreen press works like Space. Drag to aim and lift to swing.
- For two devices, choose **Multiplayer → Create room**. Send the link or six-character code to your friend. Both players see their own paddle in red at the near end.
- For one device, select **Same device**. The near player uses the mouse and Space. The far player aims with A and D, holds W to charge and releases W to swing. On touchscreens each player uses their own half.
- Escape pauses offline play. Online play keeps running while the leave prompt is open.
- Difficulty and your best rally are saved in the current browser.

## Run locally

Use Node.js 22.12 or newer. Run `npm ci` and `npm run dev` to develop. For production, use `npm run build` followed by `npm start`. The production server defaults to http://127.0.0.1:8080 and serves WebSockets at /play. Set BIND and PORT to change the listening address. Set PUBLIC_HOST only behind HTTPS with the original Host header preserved.

## Verify

Run `npm test` for the match rules and physics. Install the Playwright Chromium runtime with `npx playwright install chromium` if needed. Run `npm run test:browser` for browser controls and an online rally in two browser contexts. Set TARGET to test an existing deployed site.

## Hosting

The Dockerfile builds a non-root runtime with the bundled client and the WebSocket server. Readiness is at /readyz. The online service stores rooms in one process and has no database. Restarting ends active rooms. Visitors can open this public site without an account. Unlisted room links let anyone who has the code join an available seat.

For a longer two-browser check set `FULL_MATCH=1` when running `npm run test:browser`. This also plays to five points, agrees to a rematch, checks the reset and verifies that the guest can serve first.
