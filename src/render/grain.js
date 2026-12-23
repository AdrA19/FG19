import * as THREE from 'three';

// What concrete, brick, roof sheets and the like are made of: one small picture
// for all of them, laid over their plain colours by where in the world they are.

/** Smooth noise from 0 to 1 for u and v from 0 to 1, that joins up with itself; `n` spots across. */
export function cloudy(n) {
  const dots = Array.from({ length: n * n }, () => Math.random()), ease = (t) => t * t * (3 - 2 * t);
  return (u, v) => {
    const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y), a = ease(x - i), b = ease(y - j);
    const at = (p, q) => dots[(((q % n) + n) % n) * n + (((p % n) + n) % n)];
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
  };
}

/** A picture of numbers instead of colours, n x n, that repeats; `at` gives four from 0 to 1. */
export function numbers(n, at) {
  const data = new Uint8Array(n * n * 4);
  for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++) for (const v of at(x / n, y / n)) data[i++] = Math.max(0, Math.min(255, v * 255));
  const t = new THREE.DataTexture(data, n, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  t.userData.shared = true;
  return t;
}

let made = null;
/** Grit and stains, bricks, ribs, slabs. A half is no change; it is about that on the whole, so nothing gets brighter. */
function tile() {
  if (made) return made;
  const big = cloudy(5), mid = cloudy(17), tones = Array.from({ length: 24 * 8 }, () => Math.random());
  return made = numbers(256, (u, v) => {
    const course = Math.floor(v * 24), along = (u * 8 + (course % 2) / 2) % 8, brick = Math.floor(along);
    const joint = v * 24 - course < 0.16 || along - brick < 0.055;
    const rib = Math.abs(((u * 8) % 1) - 0.5) * 2;
    return [
      0.5 + (big(u, v) - 0.5) * 0.55 + (mid(u, v) - 0.5) * 0.3 + (Math.random() - 0.5) * 0.3,
      joint ? 0.72 : 0.33 + tones[course * 8 + brick] * 0.26,
      rib > 0.8 ? 0.22 : rib > 0.62 ? 0.72 : 0.54,
      u < 0.008 || v < 0.008 ? 0.05 : 0.51,
    ];
  });
}

/**
 * Lay it over a material, for things that stand still. `size`: how many metres
 * the picture is wide; the rest is how strong each part of it shows, 0 to 1.
 * Everything that differs is in uniforms: materials share one program.
 */
export function grain(material, size, { grit = 0.25, brick = 0, ribs = 0, slabs = 0 } = {}) {
  const uniforms = { grainTile: { value: tile() }, grainSize: { value: size }, grainHow: { value: new THREE.Vector4(grit, brick, ribs, slabs) } };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSpot, vSide;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vSpot = (modelMatrix * vec4(transformed, 1.0)).xyz; vSide = mat3(modelMatrix) * objectNormal;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSpot, vSide; uniform sampler2D grainTile; uniform float grainSize; uniform vec4 grainHow;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          vec3 side = abs(vSide);
          bool lies = side.y > max(side.x, side.z);
          vec2 spot = (lies ? vSpot.xz : side.x > side.z ? vSpot.zy : vSpot.xy) / grainSize;
          float stain = texture2D(grainTile, spot * (lies ? vec2(0.16) : vec2(0.16, 0.05))).r; // on walls it has run down
          diffuseColor.rgb *= max(0.2, 1.0 + 2.0 * (dot(texture2D(grainTile, spot) - 0.5, grainHow) + (stain - 0.5) * grainHow.x));
        }`);
  };
  return material;
}
