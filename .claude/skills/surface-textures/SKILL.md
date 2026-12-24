---
name: surface-textures
description: How to make surfaces look real or on style - materials, tiling patterns, wear, dirt, cloth, ground, wood, metal, painted by hand or made in code. Use when making or improving textures and materials for a game, a 3D scene or a website.
---
# Surfaces

## Before you paint
- Which style: real, stylised, flat, pixel? Keep to it everywhere.
- How close does anybody get, and how big is it on the screen? Detail goes where people look.
- Work in true sizes. Things that are two times too big or small are what makes a scene look like a toy.

## What makes it believable
- Variation at three sizes: large patches, medium shapes, fine grain. A flat colour with noise on it is still a flat colour.
- Wear where it would happen: edges, corners, where hands and feet go, where water runs.
- Shine tells people the material: vary roughness, not only colour.
- No repeats you can see: turn or shift a second layer, mix by place, break up the grid. No seams at a tile's edge.
- Colours a bit less strong than you think. Painted dark edges weak (about 15%) if light and shadow already do the work.

## Getting it right technically
- Colour pictures are sRGB, normal, roughness and other data maps are linear.
- Mipmaps, and anisotropy for ground and anything seen at a low angle.
- A see-through picture: colour in the material and only the pattern in the alpha, or its smaller versions turn dark at the edges.
- Same size of detail on neighbouring things. No picture stretched over a shape it doesn't fit.
- Share pictures between things. Detail in one shared tile costs less than a big picture each.
- Check every quality level the project has, not only the best one.

## Sources
Made in code or by the user is safest. Otherwise check the licence and name the source. Don't copy other people's logos, characters or brands.
