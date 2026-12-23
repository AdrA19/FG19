import { HALF_L, HALF_W, BOX_DEPTH, BOX_W, SIX_DEPTH, SIX_W, CIRCLE_R, PEN_SPOT } from '../sim/constants.js';
import { useAir } from './air.js';

// The lines on the pitch, worked out for every pixel on the screen instead of
// painted in a picture: sharp close up, and smooth far away.
const n = (v) => v.toFixed(4);

const GLSL = `
/** How much of this pixel a line covers; s is how far it is from the middle of the line, w half its width. */
float lineAt(float s, float w) {
  float p = max(length(vec2(dFdx(s), dFdy(s))), 1e-4);
  return clamp((min(s + p * 0.5, w) - max(s - p * 0.5, -w)) / p, 0.0, 1.0);
}
float spotAt(float s) { return clamp(0.5 - s / max(length(vec2(dFdx(s), dFdy(s))), 1e-4), 0.0, 1.0); }
float boxAt(vec2 p, vec2 h) { vec2 d = abs(p) - h; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
`;

/** Orange in snow, where white ones could not be seen. */
const SNOWY = 'vec3(0.72, 0.16, 0.02)';
/** Draw the lines on `shader`, whose map covers `w` by `d` metres around the middle of the pitch. Pro pitches have a few more. */
export function drawLines(shader, w, d, { half, colour, full }) {
  useAir(shader);
  const L = n(HALF_L), W = n(HALF_W), hw = n(half), spot = n(HALF_L - PEN_SPOT);
  const box = (depth, wide) => `ink = max(ink, lineAt(boxAt(q - vec2(${n(HALF_L - depth / 2)}, 0.0), vec2(${n(depth / 2)}, ${n(wide / 2)})), ${hw}));`;
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <map_pars_fragment>', `#include <map_pars_fragment>\n${GLSL}`)
    .replace('#include <map_fragment>', `#include <map_fragment>
      {
        vec2 at = (vMapUv - 0.5) * vec2(${n(w)}, ${n(d)}), q = abs(at); // the same in all four corners
        float ink = lineAt(boxAt(at, vec2(${L}, ${W})), ${hw});
        // Worked out everywhere and only then cut off, as the size of a pixel comes from the ones next to it.
        ink = max(ink, lineAt(at.x, ${hw}) * step(q.y, ${W}));
        ink = max(ink, lineAt(length(at) - ${n(CIRCLE_R)}, ${hw}));
        ink = max(ink, spotAt(length(at) - ${full ? '0.25' : '0.14'}));
        ${box(BOX_DEPTH, BOX_W)}
        float fromSpot = length(q - vec2(${spot}, 0.0));
        ink = max(ink, spotAt(fromSpot - ${full ? '0.2' : '0.12'}));
        ${full ? `${box(SIX_DEPTH, SIX_W)}
        ink = max(ink, lineAt(fromSpot - ${n(CIRCLE_R)}, ${hw}) * step(q.x, ${n(HALF_L - BOX_DEPTH)}));
        ink = max(ink, lineAt(length(q - vec2(${L}, ${W})) - 1.0, ${hw}) * step(q.x, ${L}) * step(q.y, ${W}));` : ''}
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(${colour.map(n).join(', ')}), ${SNOWY}, snow), ink * 0.94);
      }`);
}
