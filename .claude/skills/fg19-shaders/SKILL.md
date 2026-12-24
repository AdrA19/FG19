---
name: fg19-shaders
description: How light and shaders work in FG 19 and how to change them without breaking the picture. Use for lights, shadows, materials, sky, weather, time of day, bloom, pixel mode or any GLSL in the game.
---
# Light and shaders in FG 19

## What the user hates
Glow, too much bloom, shining heads, a pitch or markings that glow, and everything simply made brighter. More real means better shadows and calmer light. No bloom on medium.

## Where
- Weather and time of day: `src/render/air.js`. `AIR.wet`, `AIR.snow` and `AIR.eve` are written there and only read elsewhere.
- Shade under people, light on skin: `light.js`. The optional shaders pass: `shade.js`. Lights, sky and shadow camera: `world.js`.
- Renderer, composer, tone mapping, pixel mode and `applyQuality`: `src/main.js`.
- Ultra low and low have materials of their own in `blocks.js`.

## Writing GLSL here
- Check every chunk name, varying and uniform against the Three.js in `vendor/`: it must exist in that version.
- Floats with a dot, no int and float mixed. Declare everything for every material the piece is put on.
- Pieces put after the same include: the one added last runs first. On the pitch the calls go blades, lines, shaders, textures.
- Three.js picks a program by the text of `onBeforeCompile`. Two materials with different numbers inside that text would share the wrong one: use uniforms.
- Keep pieces short, with the plain look as the fallback. A mistake hides the pitch or the players.
- Another member reads each piece before it counts as done.

## During a match
Change uniforms only. No light added or removed, no `needsUpdate`, no second shadow light. Fog: near, far and colour of the fog that is there. The reflection at most 3 times a match, with the ball dead. Limits are in the fg19-speed skill.
