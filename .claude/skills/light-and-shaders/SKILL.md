---
name: light-and-shaders
description: How to light a 3D scene and write shaders without breaking the picture - shadows, materials, sky, weather, bloom and other effects, GLSL or WGSL, Three.js and WebGL. Use for any work on light, materials or picture effects.
---
# Light and shaders

## Light
- One main light with a clear direction, soft light from the sky or room, and shadows that put things on the ground. Get that right before any effect.
- Better doesn't mean brighter. If everything is bright, nothing is.
- One exposure and tone mapping for the whole picture. Bloom only for what really shines, and little of it.
- Shadows: start at the foot, no crawling edges when the camera moves, no stripes. Contact shade under things does more than a sharp shadow map.
- Skin, cloth, grass and metal each react in their own way. Matte things don't get highlights.

## Writing shader code
- Check every chunk, varying and uniform against the exact version of the engine in the project. Names change between versions.
- GLSL: floats with a dot, no int and float mixed, everything declared for every material the piece is used on.
- In Three.js, pieces put after the same include run in reverse: the one added last runs first. Materials share a program by the text of `onBeforeCompile`, so different numbers belong in uniforms.
- Keep pieces short, one job each, with the plain look as the fallback. A mistake can make the whole thing disappear.
- Let somebody else read it, or compile it, before it counts as done.

## Cost
- Work per pixel counts most: texture reads, full-screen passes, see-through layers on top of each other.
- While things move, change uniforms only: no lights added or removed, no recompiling.
- Every quality level gets something it can pay for. Name the cost of what you add.

## Weather, time and mood
- Change light, sky, fog and surfaces together. Rain without wet ground looks like a filter.
- Keep what matters easy to see: people, text and controls come before atmosphere.
