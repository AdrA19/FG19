# FG 19

A browser football game in plain JavaScript and Three.js, packed into one offline file. README.md says what is where.

## Branches
- `source`: all the code. Work here.
- `main`: the finished game in one file, `index.html` (GitHub Pages), and a README, which is `README.main.md` here. Made with `npm run single`, then copied over. Nothing else goes there: the user wants the game to be a single HTML file.

## What the user wants
- Don't run the game, a browser or the tests unless they ask. Say plainly what was not tested.
- Texts in the game: short, plain words.
- Hates: lag, glow, bloom, shining heads, everything simply made brighter, clutter, things on top of each other, slow or soft controls.
- Settled, leave alone: head shapes, jaws, hair styles, the mix of skin tones, no beards.
- What a match decides is skill, not dice. The computer's choices and its own kicks may be random.
- Clubs the user has edited in the game stay as they are.
- Badges are our own drawings, not copies of real logos.

## Technical
- `src/sim` runs 120 steps a second and gives the same result for the same seed. It knows nothing about drawing.
- Every graphics level counts: ultra low (blocks), low (circles), medium, high, plus shaders and pixel mode.
- No new libraries, picture files or anything from the internet. Everything is painted in code.
- During a match change uniforms only: no lights added or removed, no `needsUpdate` on materials.
- On the pitch material the calls go blades, lines, shaders' piece, textures' piece (the last added runs first).
- There is no weather: the user had it taken out. The time of day comes from `airAt()` in `src/render/air.js`.
- Shared textures are marked `userData.shared`. Players are drawn between two steps by `ahead()` in `src/main.js`.
- Online: the host's browser runs the match. Check everything that comes in; raise `VERSION` in `src/net/wire.js` when old copies would no longer understand new ones.
- New fields in saves need a default: old saves must keep loading.

## Extra cost allowed for something new
| | ultra low | low | medium | high |
|---|---|---|---|---|
| texture memory | 1 MB | 2 MB | 12 MB | 24 MB |
| work before the first picture | none | none | 60 ms | 120 ms |
| draw calls a frame | 4 | 6 | 12 | 18 |
| pitch shader, texture reads | 0 | 0 | 2 | 4 |

These are limits we set, not measurements.
