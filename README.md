# Touchline — First-Person Football

An original 11-a-side football game for the browser, built around a **first-person mode**: you see the match through your player's eyes, aim shots with the crosshair, and control one player at a time: you choose when to switch (Tab / Z), or lock to one player in Pro mode. A classic broadcast camera is there too.

Plain static files, no build step, so it runs straight from **GitHub Pages**.

## Play

- **Online:** enable GitHub Pages for this repo (see below), then open `https://<user>.github.io/<repo>/`.
- **Locally:** serve the folder over HTTP (ES modules don't load from `file://`):
  ```bash
  python3 -m http.server 8000
  ```
  then open http://localhost:8000.

## Controls

| Key | Action |
| --- | --- |
| Mouse | Look / aim (first person, click the game to lock the mouse) |
| W A S D | Move (strafe in first person) |
| Shift | Sprint (heavier touches, drains stamina) |
| X | Close control / shield |
| Q / E (hold) | Curl the next kick left / right |
| F | Tackle; slide tackle while sprinting |
| Space | Jump (headers) |
| Tab / Z | Switch to the teammate best placed for the ball (the only way you change player, unless you turn auto-switch on in the menu) |
| R | Call for the ball |
| 1 – 5 | Quick mentality: park the bus, defensive, balanced, attacking, all-out attack |
| T | Tactics panel (pauses the match) |
| V | Toggle first person / broadcast camera |
| H | Show / hide the controls panel (the controls for your situation are bolded) |
| Esc / P | Pause (settings: sensitivity, FOV, invert Y, graphics quality, touch cam, volume) |

**The three action buttons change with the situation** (they're shown on screen, next to the minimap):

| Button | You have the ball | A teammate has it | Opponents have it |
| --- | --- | --- | --- |
| Left click / J | **Hard**: shot where you aim, volley or header | First-time shot | **Pressure**: hold to close down the ball and tackle; tap next to the carrier to tackle at once |
| Right click / K | **Low**: ground pass to the ringed teammate | Call for the ball | **Slide** tackle |
| Middle click / C / L | **Lofted**: pass or cross | Switch player | **Switch** player |

Kicks are hold-and-release: longer = harder. A button keeps the meaning it had when you pressed it.

**On a phone or tablet** (landscape): left thumb moves, pushing to the edge sprints; drag on the right half to look; the same three buttons are at the bottom right.

**Dribbling is touch-based:** the ball isn't stuck to your feet. Each touch knocks it ahead in the direction you're moving and it rolls freely until you reach it again. Jogging gives a normal touch, **Shift** pushes it further (fast but easy to lose), **X** keeps it tight, and letting go of the movement keys traps it under your foot. Anyone, teammate or opponent, who gets a foot to it first can play it.

The **touch cam** (a small over-the-shoulder view) pops up when the ball is at your feet but out of your first-person view.

## Light and dark

**Light** mode is an ivory interface and a day match in the sun; **dark** mode is a slate interface and a night match under floodlights. Pick one on the menu or the pause screen; **Auto** follows your device.

## Game plan & tactics

Set before kick-off on the menu, or mid-match with **T** (or quick mentality keys **1–5**). Your AI teammates follow it:

- **Formation:** 4-3-3, 4-4-2, 4-2-3-1, 3-5-2, 5-3-2 (changes roles and positions live)
- **Mentality:** how high the whole block sits, how often players make runs, how keen they are to shoot from range
- **Build-up:** Possession (short and patient), Balanced, Direct (long balls in behind), Counter (break fast after winning it back)
- **Pressing:** stand off, mid block, or high press (with a second presser cutting off the pass)
- **Defensive line** and **width**, and whether wide players cross

The AI opponent changes its own plan when it's losing or protecting a lead late on.

## Under the hood

- `src/sim/` is the whole match as plain JavaScript with no rendering, so it runs headless in Node:
  - `ball.js`: gravity, quadratic drag, Magnus effect (curl, dip, float), bounce/spin interaction, posts and crossbar, nets, advertising boards; a trajectory solver so the ball goes where the crosshair points
  - `player.js`: acceleration/braking, turning, sprint and stamina, jumps, slides, keeper dives
  - `match.js`: dribbling, first touch, tackles and fouls, keeper saves, offside, throw-ins, corners, goal kicks, free kicks, penalties, halves
  - `ai.js` / `tactics.js`: team shape, pressing, passing choices, runs, goalkeeping, set pieces, game plans
- `src/render/`: Three.js stadium, players and animation. `src/controller.js`: first-person and broadcast controls.
- `vendor/`: Three.js r188 and its post-processing add-ons (bloom), MIT licensed, vendored so the game needs no CDN.

```bash
npm test   # runs full AI-vs-AI matches and the tactics checks headlessly
```

## Deploying to GitHub Pages

The site is plain static files served from the repository root: **Settings → Pages → Deploy from a branch → `main` / `(root)`**. Every push to `main` republishes it. The `Tests` workflow runs `npm test` on every push and pull request.
