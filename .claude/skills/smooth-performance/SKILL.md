---
name: smooth-performance
description: How to find and fix what makes a website, app or game slow - stutter, lag, slow start, heavy frames, memory that grows. Use for any performance work, or to set limits before adding something heavy.
---
# Fast and smooth

## Find it before you fix it
- Say which it is: slow to start, stutters now and then, slow all the time, or gets slower the longer it runs. Each has other causes.
- Count what happens per frame, per click or per item: draw calls, page writes, requests, objects made, passes over a list.
- Give counts from the code or numbers somebody measured. Never call a change faster in milliseconds that nobody has measured.
- Biggest cost first. Leave alone what doesn't show.

## Usual causes
- **Frame work:** writing to the page when nothing changed, reading layout after writing it, the same thing worked out twice, work for what nobody sees.
- **Stutter:** new objects in hot loops, compiling shaders or uploading pictures while something moves, big work in one go. Prepare it before, or spread it over frames.
- **Slow start:** everything loaded at once. Load what the first screen needs, the rest later or when asked for.
- **Growing memory:** listeners, timers, textures and views that are never let go. Whoever makes something also frees it.
- **Lists and data:** loops inside loops, asking for one item at a time, no paging.

## In 3D
- Fewer draw calls: merge what never moves, use instancing for many of the same, simpler shapes far away, skip what is out of view.
- During play change uniforms only: not `needsUpdate`, defines or the number of lights.
- Set limits for each quality level: texture memory, draw calls, texture reads, full-screen passes. Write them in the project's notes.
- If a device can't keep up, draw fewer pixels before anything else.

## Rules
- What it does stays the same. If a result could change, say so and ask.
- Never make controls slower or softer to hide a stutter.
- The simplest code that is fast enough wins. A clever trick needs a comment that says why.
