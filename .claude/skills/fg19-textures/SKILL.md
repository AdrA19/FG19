---
name: fg19-textures
description: How surfaces are made in FG 19 - everything is painted in code, true sizes, what is settled and what the user dislikes. Use when changing grass, crowd, stands, ball, kits, boards, the rooftop or the city.
---
# Surfaces in FG 19

Everything is painted on canvases or worked out in shaders. There are no picture files, and none are added: the game is one offline file.

## Where
- Pitch: `src/render/world.js` (`drawGrass`), lines in `lines.js`. Grain on concrete, brick and roofs: `grain.js`.
- Stands and boards: `ground.js`. Crowd and flags: `crowd.js`. Ball: `ball.js`. Rooftop and city: `cage.js`, `rooftop.js`.
- Kits, cloth, boots, faces: `players.js` (`sewn` for weave, mud and wet cloth). Kits from files: `kitsheet.js`. Ultra low and low: `blocks.js`.

## Rules
- Every graphics level counts: ultra low (blocks), low (circles), medium, high, and pixel mode.
- Work in true sizes: a fan is about 50 cm wide, a row 85 cm, a net hole 12 cm.
- Pictures are sRGB, normal and roughness maps are linear. Mipmaps and anisotropy on what is seen at a low angle.
- No visible repeats and no seams at a tile's edge. A see-through picture gets its colour from the material and only the pattern in `alphaMap`, or its small versions turn dark.
- Painted dark edges at most 15%: the shaders pass adds its own.
- Kits from files stay as the player made them: weave only, no painted seams. They show on every level.
- Limits are in the fg19-speed skill.
- Any piece of GLSL is read by shaders before it counts as done.

## Settled by the user: leave alone
Head shapes, jaws, hair styles, the mix of skin tones, no beards. Pitch lines sharp, never glowing or jagged. Badges are our own drawings on a club's theme, not copies of real logos.
