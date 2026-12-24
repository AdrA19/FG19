---
name: fg19-speed
description: What keeps FG 19 smooth - limits per graphics level, where the time goes, and rules for changing the frame loop or the match. Use for any performance work on the game or before adding something heavy.
---
# Keeping FG 19 smooth

## Extra cost allowed (new work, textures and shaders together)
| | ultra low | low | medium | high |
|---|---|---|---|---|
| texture memory | 1 MB | 2 MB | 12 MB | 24 MB |
| work before the first picture | none | none | 60 ms | 120 ms |
| draw calls a frame | 4 | 6 | 12 | 18 |
| pitch shader, texture reads | 0 | 0 | 2 | 4 |
| cloth or skin shader, texture reads | 0 | 0 | 1 | 2 |

These are limits we set, not measurements.

## Where to look
- `frame()` in `src/main.js`, `updateHUD`, `keepUp` (draws fewer pixels when the computer can't follow), `warmUp` (compiles before kick-off).
- `PlayerView` in `src/render/players.js` and `src/render/animate.js`: work for each of 22 players, every frame.
- `src/sim`: 120 steps a second. New objects there make the garbage collector stutter.

## Rules
- Nothing may change how the game plays: in `src/sim` the same arithmetic and the same order of random numbers.
- During a match change uniforms only. Never `needsUpdate` on a material, a define, or the number of lights: that compiles shaders again.
- Uploads during play: at most 64 KB a frame.
- The players and the ball are drawn between two steps of the match and put back exactly (`ahead` in `src/main.js`). Read positions inside it for drawing, outside it for deciding.
- Shared textures are marked `userData.shared` and are not thrown away with one player.
- Write to the page only when a value has changed (`write`, `isNew`).
- Never make controls or the camera switch slower or softer to hide a stutter.
- Give counts from the code. Never call something faster in milliseconds that nobody has measured.
