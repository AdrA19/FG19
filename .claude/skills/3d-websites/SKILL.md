---
name: 3d-websites
description: How to design and build interactive websites with live 3D (Three.js, WebGL) that look good, load fast and work on phones - scenes, cameras, scroll and pointer control, models, loading, fallbacks and accessibility. Use for 3D landing pages, product viewers, showcases, portfolios, scroll stories or any page with a 3D scene in it.
---
# 3D interactive websites

## Decide first
1. What is the one thing people should do or understand? The 3D has to serve that. If a picture says it as well, use a picture.
2. What does the visitor control: turning an object, scrolling through a story, walking around, choosing colours or parts? Pick one main control and make it obvious.
3. What do they see before the 3D is ready, and where it can't run?

## Shape of the page
- Real HTML for headings, text, links and buttons, over or beside a canvas. Text in the 3D scene can't be read out, searched or selected.
- One canvas and one renderer for the whole page. Several views: draw them with scissor and viewport.
- The canvas must not trap the page: vertical swipes and the wheel keep scrolling, unless the visitor has chosen to enter the scene.
- Say how it works in a few words ("Drag to turn"), and drop the hint once they have done it.

## Look
- Get light and composition right before adding effects: one key light, a soft environment, a shadow that puts the object on the ground.
- Set colour space and tone mapping once: sRGB for colour pictures, linear for normal and roughness maps.
- Few colours, one accent, one or two typefaces. Avoid the usual look: purple gradients, floating glass cards, particles for no reason, bloom on everything.
- Contrast of text over a moving scene has to hold for every frame: give it a calm area or a solid panel.

## Movement
- Direct control answers at once. Only what moves by itself may ease.
- Scroll stories: scroll position sets the target, the frame loop follows it. Never do heavy work in the scroll event, and it must work backwards.
- Limit the camera: how close, how far, how steep, never through the floor or into the object.
- With "reduce motion" on: no moving camera, no parallax, still pictures or short fades.

## Models
- glTF (`.glb`), compressed with Meshopt or Draco, pictures as KTX2 or WebP. Only the detail that is seen.
- Merge what never moves and use instancing for many of the same. Fewer materials means fewer draw calls.
- Check the licence of every model, picture and font, and name the source. Don't use other people's brands or logos.
- Simple things can be made in code: no file to load at all.

## Loading and speed
- The page is readable and usable before the 3D arrives. Load the 3D code only when its part comes near the screen.
- A still picture of the first view stands in its place, then the canvas takes over without a jump.
- Show real progress for anything over a second.
- Pixel ratio 2 at most, lower on weak devices. Draw only when something changes, and stop when the canvas is out of view or the tab is hidden.
- Aim for a first view under about 3 MB and 100 draw calls on a phone. These are goals to check, not promises.
- Compile and upload before showing (`renderer.compileAsync`), and free geometries, materials and textures you are done with.

## Always handle
- No WebGL or a lost context: keep the still picture and the text, and don't leave a black box.
- Resize, turning the phone, safe areas, and a notch.
- Touch, mouse and keyboard: everything you can click in the scene also has a button or key, with a visible focus.
- The canvas has a short description for screen readers; what changes in the scene is also said in text.
- Sound only after a click, with a way to turn it off.

## In this repo
- FG 19 is one offline file: no new libraries, no files from the internet. Three.js is in `vendor/`.
- The home page shows a live match behind the menus (`startDemo` in `src/main.js`, `.home` in `style.css`, `game.html`).
- Keep the colours and fonts of the menus. The user hates clutter, things on top of each other, glow and lag.
- Follow fg19-speed for limits. Ask shaders about light and textures about surfaces.
- `main` holds only the finished game; a separate site goes where the user says.

## Before you call it done
Read it once as a visitor on a slow phone, once with the keyboard only, once with reduced motion, and once with no WebGL. Say which of these you really tried and which you only read in the code.
