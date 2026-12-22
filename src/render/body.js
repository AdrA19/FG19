import * as THREE from 'three';
import { bone, near, melt, skinOver } from './flesh.js';

// Shared body-part geometry. Everything is lofted: a stack of elliptical
// cross-sections, so limbs get real muscle shapes instead of tubes.
// Axes: +x front, +y up, z sideways. u = 0.25 faces front, 0.75 the back.

/**
 * sections: top to bottom, [y, radius front-back, radius sideways, x offset].
 * square < 1 flattens the sides; wave(y, angle) pushes the cloth in and out (m).
 */
function loft(sections, seg = 16, steps = 3, bumps = null, { square = 1, wave = null } = {}) {
  const rows = rowsOf(sections, steps);
  const top = rows[0][0], h = top - Math.min(...rows.map((row) => row[0]));
  return grid(rows.length, seg, (r, u) => {
    const [y, rx, rz, cx] = rows[r];
    const a = u * Math.PI * 2, k = wave ? wave(y, a) : 0;
    const s = Math.sin(a), c = Math.cos(a), flat = (v) => Math.sign(v) * Math.abs(v) ** square;
    return [cx + flat(s) * (rx + k), y, flat(c) * (rz + k), 1 - (top - y) / h];
  }, bumps);
}
/** The sections with `steps` rows from each to the next. Catmull-Rom keeps the silhouette smooth. */
function rowsOf(sections, steps) {
  const rows = [];
  const at = (i) => sections[Math.max(0, Math.min(sections.length - 1, i))];
  for (let i = 0; i < sections.length - 1; i++) {
    for (let k = 0; k < steps; k++) {
      const t = k / steps;
      rows.push([0, 1, 2, 3].map((c) => {
        const [a, b, d, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)].map((s) => s[c] || 0);
        const v = 0.5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t * t * t);
        return c === 1 || c === 2 ? Math.max(0.001, v) : v;
      }));
    }
  }
  rows.push([0, 1, 2, 3].map((c) => sections[sections.length - 1][c] || 0));
  return rows;
}

/** Closed-around surface from point(row, u) => [x, y, z, v]. */
function grid(rows, seg, point, bumps = null) {
  const pos = [], uv = [], idx = [];
  for (let r = 0; r < rows; r++) {
    for (let s = 0; s <= seg; s++) {
      const [x, y, z, v] = point(r, s / seg);
      pos.push(x, y, z); uv.push(s / seg, v);
    }
  }
  const w = seg + 1;
  for (let r = 0; r < rows - 1; r++) {
    for (let s = 0; s < seg; s++) {
      const a = r * w + s, b = a + w;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  // Close the shading seam where u wraps round.
  const normals = () => {
    g.computeVertexNormals();
    const n = g.attributes.normal, v = new THREE.Vector3();
    for (let r = 0; r < rows; r++) {
      const a = r * w, b = a + seg;
      v.set(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize();
      n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z);
    }
  };
  normals();
  if (bumps) { sculpt(g, bumps); normals(); }
  return g;
}

/**
 * Muscles and bones: push the surface in or out around a point.
 * bumps: [x, y, z, radius, amount]; z != 0 is mirrored to the other side.
 */
function sculpt(g, bumps) {
  const p = g.attributes.position, n = g.attributes.normal;
  const all = bumps.flatMap((b) => (b[2] ? [b, [b[0], b[1], -b[2], b[3], b[4]]] : [b]));
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    let k = 0;
    for (const [bx, by, bz, r, amount] of all) k += amount * Math.exp(-((x - bx) ** 2 + (y - by) ** 2 + (z - bz) ** 2) / (r * r));
    p.setXYZ(i, x + n.getX(i) * k, y + n.getY(i) * k, z + n.getZ(i) * k);
  }
}

function merge(list) {
  const out = new THREE.BufferGeometry();
  const flat = list.map((g) => g.toNonIndexed());
  for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]]) {
    const all = [];
    for (const g of flat) for (const v of g.attributes[name].array) all.push(v);
    out.setAttribute(name, new THREE.Float32BufferAttribute(all, size));
  }
  return out;
}

const step = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- head
// Millimetre-true proportions: eyes at 0.008, nose at -0.03, mouth at -0.052, chin at -0.104.
const HEAD = [
  [0.13, 0.004, 0.004, -0.014], [0.1235, 0.045, 0.036, -0.014], [0.108, 0.074, 0.059, -0.014], [0.085, 0.093, 0.0725, -0.012],
  [0.055, 0.1025, 0.0785, -0.01], [0.02, 0.104, 0.0785, -0.008], [-0.01, 0.099, 0.0765, -0.004], [-0.03, 0.093, 0.0705, 0.001],
  [-0.048, 0.087, 0.0685, 0.006], [-0.06, 0.083, 0.0675, 0.009], [-0.072, 0.077, 0.0635, 0.0145], [-0.086, 0.067, 0.054, 0.0225], [-0.098, 0.057, 0.0435, 0.03], [-0.107, 0.048, 0.035, 0.035],
];
export const HEAD_TOP = 0.13, HEAD_BOTTOM = -0.107;
/** The edge of the jaw, x metres in front of the ears: level under the chin, then straight up to the corner below the ear. */
const CHIN = 0.07, CORNER = -0.014;
const jaw = (x) => (x > CORNER ? -0.106 + 0.038 * Math.min(1, Math.max(0, (CHIN - x) / (CHIN - CORNER))) ** 1.25 : Math.min(-0.03, -0.068 + (CORNER - x) * 1.1));
const PROFILE = rowsOf(HEAD, 12);
/** Not everyone has the same head: wider or narrower at the jaw and the cheeks, a longer or stronger chin, a broader nose. */
export const HEADS = [
  { jaw: 0, long: 0.04, chin: 2 }, // square
  { jaw: -0.07, long: 0.16, chin: 3, cheek: -0.03 }, // long
  { jaw: 0.045, long: -0.02, chin: 0, cheek: 0.02, nose: 0.25 }, // heavy
  { jaw: -0.08, long: 0.02, chin: 4, cheek: 0.04 }, // high cheekbones, pointed chin
  { jaw: 0.025, long: 0.12, chin: 4, nose: 0.15 }, // big jaw
];

/** Radius front-back, radius sideways and x offset of the head at height y. */
function headAt(y) {
  let i = 1;
  while (i < PROFILE.length - 1 && PROFILE[i][0] > y) i++;
  const a = PROFILE[i - 1], b = PROFILE[i], t = Math.max(0, Math.min(1, (a[0] - y) / (a[0] - b[0] || 1)));
  return [1, 2, 3].map((c) => a[c] + (b[c] - a[c]) * t);
}
const BOXY = 0.92; // a head is a little squarer than an ellipse
const boxy = (v) => Math.sign(v) * Math.abs(v) ** BOXY;

/** How far the features stand out (mm) at height y and z to the side (mm). */
const hill = (d, r) => Math.exp(-((d / r) ** 2));
/** The eye: behind the edge of the lids it drops back into the head, and the ball sits down in there. */
function eyeball(y, z) {
  const r = Math.hypot((z - 0.5) / 17.5, (y - 0.6) / 7.4), lids = 2.4 * hill(r - 1.14, 0.2);
  return r > 1 ? lids : lids + Math.min(1, (1 - r) * 4) * (-9 + 4.5 * (1 - r * r));
}
function relief(y, z, shape) {
  const s = Math.abs(z), at = (sy, sz, ry, rz, k) => k * hill(y - sy, ry) * hill(s - sz, rz);
  // The nose: from between the brows out to the tip, then sharply back under.
  const down = Math.max(0, Math.min(1, (26 - y) / 46)), under = Math.max(0, Math.min(1, (y + 34) / 10));
  const ridge = (2 + 16 * down ** 1.25) * under * under * (3 - 2 * under) * (y < 26 ? 1 : 0) * Math.min(1, (26 - y) / 10);
  const wide = (6.5 + 4 * down ** 3) * (1 + (shape.nose || 0));
  return ridge * hill(s, wide) + at(-24, 11.5, 5.5, 5, 4.5) // nose, nostrils
    + at(9, 31, 12, 17, -8) + at(27, 25, 6.5, 22, 4.6) + eyeball(y - 8, s - 31.5) // sockets, brow, and the eyes in them
    + at(-46, 0, 15, 24, 2.4) + at(-48, 5, 3.6, 13, 2.2) + at(-57.5, 0, 4.2, 13, 3) + at(-69, 0, 5.5, 18, -3.8) + at(-91, 0, 11, 16, 5.5 + shape.chin * 0.7) + at(-95, 15, 10, 10, 2) // mouth, lips, the dip under them, a square chin
    + at(-13, 52, 11, 15, 4.2) + at(-42, 46, 15, 14, -1.9) + at(-66, 56, 15, 15, 1); // cheekbones, the hollow below them, the corner of the jaw
}
/** Point on the face at height y and angle t from straight ahead. */
function skull(y, t, shape = HEADS[0]) {
  const [rx, rz, cx] = headAt(y), f = Math.cos(t), z = -boxy(Math.sin(t)) * rz;
  const d = f > 0 ? relief(y * 1000, z * 1000, shape) / 1000 * Math.min(1, f * 2.5) : 0;
  return [cx + boxy(f) * rx + d, y, z];
}
// The face gets most of the picture painted on the head: its front 150 degrees take up 80% of the width.
const FRONT = (75 / 180) * Math.PI, WIDE = 0.4;
/** Across the picture (0..1) to angle from straight ahead, and back. */
export const paintAngle = (u) => { const d = Math.abs(u - 0.5); return Math.sign(u - 0.5) * (d < WIDE ? (d / WIDE) * FRONT : FRONT + ((d - WIDE) / (0.5 - WIDE)) * (Math.PI - FRONT)); };
export const paintAcross = (t) => { const a = Math.abs(t); return 0.5 + Math.sign(t) * (a < FRONT ? (a / FRONT) * WIDE : WIDE + ((a - FRONT) / (Math.PI - FRONT)) * (0.5 - WIDE)); };
/** The angle at which the head is z metres wide, at height y. */
export const faceAngle = (z, y) => { const k = Math.min(1, Math.abs(z) / headAt(y)[1]); return Math.sign(z) * Math.asin(k ** (1 / BOXY)); };

function head(shape = HEADS[0]) {
  const fit = ([x, y, z, v]) => [x, y + Math.min(0, y + 0.045) * shape.long, z * (1 + shape.jaw * step(-0.02, -0.065, y) + (shape.cheek || 0) * hill(y + 0.013, 0.03)), v];
  const ys = [], low = -0.024, down = 26, under = [0.03, 0.1, 0.28, 0.6, 1];
  for (let i = 0; i < 12; i++) ys.push(0.13 - 0.082 * (i / 12) ** 1.8);
  for (let y = 0.048; y > low; y -= y < 0.021 && y > -0.004 ? 0.0014 : 0.0033) ys.push(y); // finer where the eyes are
  const upper = ys.length, v = (y) => (y - HEAD_BOTTOM) / (HEAD_TOP - HEAD_BOTTOM);
  // From the cheeks down the rows bend to follow the jaw, so its edge is a clean line. Then in under it, to the neck.
  const edge = Array.from({ length: 97 }, (_, s) => {
    const t = paintAngle(s / 96);
    let y = -0.08;
    for (let k = 0; k < 12; k++) y += (jaw(skull(y, t, shape)[0]) - y) * 0.5;
    return y;
  });
  return grid(upper + down + under.length, 96, (r, u) => {
    const t = paintAngle(u), bottom = edge[Math.round(u * 96)];
    if (r < upper) return fit([...skull(ys[r], t, shape), v(ys[r])]);
    const k = Math.min(1, (r - upper) / (down - 1)), y = low + (bottom - low) * (1 - (1 - k) ** 1.25), p = skull(y, t, shape);
    const nx = 0.002 + Math.cos(t) * 0.036, nz = -Math.sin(t) * 0.036, round = 0.2 * step(0.55, 1.25, k) ** 1.5; // the edge of the jaw is rounded off
    p[0] += (nx - p[0]) * round; p[2] += (nz - p[2]) * round;
    if (r < upper + down) return fit([...p, v(y)]);
    const i = under[r - upper - down];
    return fit([p[0] + (nx - p[0]) * i, y - 0.0022 * Math.sin(Math.min(1, i * 3) * Math.PI / 2) + 0.012 * i * i, p[2] + (nz - p[2]) * i, v(y)]);
  });
}
function ear(side) {
  const rim = new THREE.TorusGeometry(0.0185, 0.0052, 6, 16), bowl = new THREE.SphereGeometry(0.0185, 12, 8), lobe = new THREE.SphereGeometry(0.0095, 10, 8);
  rim.scale(0.74, 1.28, 1); bowl.scale(0.74, 1.25, 0.22); lobe.scale(0.95, 1.2, 0.5); lobe.translate(0.004, -0.019, 0);
  const g = merge([rim, bowl, lobe]);
  g.rotateZ(-0.12); g.rotateY(side * 0.42);
  return g;
}

/** Where the hair starts at angle `a` round the head: lower in the middle, back at the temples. */
export function hairline({ front = 0.075, side = 0.0, back = -0.06 }, a) {
  const f = Math.sin(a); // 1 front, 0 sides, -1 back
  const line = f > 0 ? side + (front - 0.009 - side) * Math.min(1, f * 1.7) ** 1.5 : side + (back - side) * Math.min(1, -f * 1.6);
  return line + 0.008 * Math.exp(-(((f - 0.78) / 0.12) ** 2)) + (Math.sin(a * 31) + Math.sin(a * 47 + 1)) * 0.0011;
}
/** Hair: a shell over the skull down to the hairline. `crest` keeps it to a strip along the middle. */
function hair(style) {
  const { thick = 0.012, sides = thick, rough = 0, crest = 0, quiff = 0 } = style;
  const rows = 26, seg = 72;
  const noise = (a, r) => Math.sin(a * 9 + r * 1.1) * Math.sin(a * 5 - r * 1.7) + Math.sin(a * 17 + r * 2.6) * 0.5;
  return grid(rows, seg, (r, u) => {
    const a = u * Math.PI * 2, f = Math.sin(a), line = hairline(style, a), t = r / (rows - 1);
    const y = HEAD_TOP - (HEAD_TOP - line) * t ** 1.9;
    const [rx, rz, cx] = headAt(f < 0 ? Math.max(y, -0.045) : y); // at the back it hangs straight down
    // Grow straight out of the skull, so thick hair stays round.
    const up = Math.max(0, Math.min(1, y / HEAD_TOP)) ** 1.6, out = Math.sqrt(1 - up * up);
    let k = sides + (thick - sides) * Math.max(0, Math.min(1, (y - 0.02) / 0.07));
    if (crest) k = sides + (k - sides) * Math.exp(-((Math.cos(a) * rz / crest) ** 2));
    k += quiff * Math.max(0, f) ** 3 * Math.exp(-(((y - 0.1) / 0.03) ** 2));
    k += rough * noise(a, r) * Math.min(1, r / 4) * (0.3 + 0.7 * up);
    k = Math.max(0.001, k * Math.min(1, (1 - t) * 4 + 0.1)); // thin out at the hairline
    return [cx + boxy(f) * (rx + k * out), y + k * up, boxy(Math.cos(a)) * (rz + k * out), 1 - t];
  });
}

export const HAIR = [
  { thick: 0.009, sides: 0.004 }, // crop
  { thick: 0.026, sides: 0.004, rough: 0.006, front: 0.082 }, // textured top, faded sides
  { thick: 0.044, sides: 0.036, rough: 0.004, front: 0.08, back: -0.07 }, // afro
  { thick: 0.014, sides: 0.01, back: -0.09, side: -0.02, bun: true }, // tied back
  { thick: 0.03, sides: 0.012, rough: 0.007, side: -0.03, back: -0.1, front: 0.072 }, // long and loose
  { thick: 0.003, sides: 0.002 }, // buzz cut
  { thick: 0.02, sides: 0.004, quiff: 0.022, rough: 0.003, front: 0.08 }, // swept up at the front
  { thick: 0.032, sides: 0.003, crest: 0.045, rough: 0.005, front: 0.086 }, // strip along the middle
  { thick: 0.036, sides: 0.006, rough: 0.013, front: 0.08 }, // curls on top
].map((style) => ({ ...style, geo: hair(style) }));

// ---------------------------------------------------------------- hands
/**
 * A hand hanging loose from the wrist: thumb to the front, palm to the body,
 * the fingers a little bent. This is the right one; `side` -1 mirrors it.
 */
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const HAND = (() => {
  const palm = [], digits = [];
  // Each finger, first finger first: where its knuckle is, how it spreads, how long and how thick.
  for (const [x, y, spread, long, w] of [[0.031, -0.094, 0.1, 0.92, 0.0112], [0.0105, -0.1, 0.02, 1, 0.0115], [-0.0105, -0.096, -0.05, 0.94, 0.011], [-0.03, -0.086, -0.13, 0.76, 0.0096]]) {
    const at = [V(x, y, 0.003)], bones = [];
    [[0.046, 0.22], [0.03, 0.55], [0.024, 0.8]].forEach(([l, bend], k) => { // each joint bends further in towards the palm
      const b = bend + (x < 0 ? 0.1 : 0);
      at.push(at[k].clone().add(V(Math.sin(spread) * l * long, -Math.cos(b) * l * long, -Math.sin(b) * l * long)));
      bones.push(bone(at[k], at[k + 1], w * (1.06 - k * 0.08), w * (0.98 - k * 0.08)));
    });
    digits.push(bones);
    palm.push(bone(V(x * 0.55, -0.012, 0), at[0], 0.0175, 0.0135));
  }
  const t = [V(0.018, -0.022, -0.004), V(0.042, -0.058, -0.014), V(0.054, -0.09, -0.021), V(0.056, -0.116, -0.026)];
  digits.push([bone(t[1], t[2], 0.0132, 0.0122), bone(t[2], t[3], 0.0122, 0.0102)]);
  palm.push(bone(t[0], t[1], 0.0195, 0.0145), bone(V(0, 0.03, 0), V(0, -0.02, 0), 0.0225, 0.0215));
  const flesh = (p) => {
    let hand = 1, d = 1;
    for (const b of palm) hand = melt(hand, near(p, b), 0.016);
    digits.forEach((bones, i) => { let f = 1; for (const b of bones) f = Math.min(f, near(p, b)); d = Math.min(d, melt(f, hand, i === 4 ? 0.02 : 0.009)); });
    return d;
  };
  const { pos, idx } = skinOver(flesh, new THREE.Box3(V(-0.065, -0.23, -0.09), V(0.085, 0.055, 0.035)), 0.0056);
  return { pos, idx };
})();
function hand(side) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(HAND.pos.map((v, i) => (i % 3 === 2 ? v * side : v)), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(HAND.pos.length / 3 * 2).fill(0), 2));
  g.setIndex(side > 0 ? HAND.idx : [...HAND.idx].reverse());
  g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------- boots
function boot() {
  // Lofted toe to heel, then laid down so the stack runs along +x.
  const g = loft([
    [0.198, 0.004, 0.006, 0.05], [0.188, 0.018, 0.028, 0.041], [0.15, 0.029, 0.044, 0.031], [0.09, 0.036, 0.045, 0.024], [0.045, 0.044, 0.04, 0.014],
    [0.0, 0.057, 0.038, 0.001], [-0.045, 0.054, 0.037, 0.003], [-0.075, 0.04, 0.028, 0.015], [-0.084, 0.004, 0.004, 0.02],
  ]);
  g.rotateZ(-Math.PI / 2);
  return g;
}
function sole() {
  const shape = loft([[0.2, 0.002, 0.004], [0.188, 0.007, 0.031], [0.14, 0.008, 0.047], [0.07, 0.008, 0.041], [0, 0.008, 0.036], [-0.05, 0.008, 0.038], [-0.082, 0.007, 0.024], [-0.09, 0.002, 0.004]], 12, 2);
  shape.rotateZ(-Math.PI / 2); shape.translate(0, -0.057, 0);
  const parts = [shape];
  for (const [x, z] of [[0.15, 0.025], [0.15, -0.025], [0.09, 0.03], [0.09, -0.03], [-0.05, 0.022], [-0.05, -0.022]]) {
    const s = new THREE.CylinderGeometry(0.007, 0.005, 0.012, 6); s.translate(x, -0.068, z); parts.push(s);
  }
  return merge(parts);
}

const CHEST = [
  [0.12, 0.45, 0.085, 0.075, 0.011], [0.13, 0.42, 0, 0.03, -0.004], [-0.115, 0.46, 0.1, 0.075, 0.01], // chest, shoulder blades
  [-0.125, 0.44, 0, 0.035, -0.008], [-0.12, 0.34, 0, 0.04, -0.009], [-0.115, 0.24, 0, 0.045, -0.009], [-0.12, 0.14, 0, 0.05, -0.006], // spine
  [0, 0.4, 0.21, 0.08, 0.006], [0, 0.18, 0.17, 0.08, -0.005], // lats, waist
];
const LEG = [
  [0.09, -0.2, 0.03, 0.1, 0.007], [0.07, -0.35, -0.035, 0.045, 0.008], [0.07, -0.34, 0.04, 0.045, 0.006], [-0.08, -0.24, 0.03, 0.1, 0.007], // quads, hamstrings
  [0.062, -0.437, 0, 0.032, 0.009], [0.05, -0.395, 0.03, 0.02, -0.003], [0.05, -0.49, 0, 0.022, 0.004], [-0.055, -0.44, 0, 0.03, -0.006], // knee
];
const CALF = [[-0.07, -0.12, 0.028, 0.045, 0.009], [-0.05, -0.2, 0, 0.03, -0.003], [0.045, -0.2, 0, 0.09, 0.003], [-0.035, -0.36, 0, 0.03, -0.004], [0, -0.4, 0.036, 0.018, 0.006]];
const ARM = [[0.045, -0.17, 0, 0.055, 0.007], [-0.045, -0.15, 0.01, 0.06, 0.006], [-0.035, -0.3, 0, 0.022, 0.005], [0.015, -0.36, 0.04, 0.045, 0.005]];

/** Cloth hangs in soft waves, more so toward the hem. */
const hang = (from, to, n, size, turn = 0) => (y, a) => size * step(from, to, y) * (Math.sin(a * n + turn) + 0.6 * Math.sin(a * (n + 2) - turn * 2 + 1));
/** The neckline sits lower at the front. */
function dip(g) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) - Math.max(-0.35, p.getX(i) / 0.06) * 0.016 * step(0.565, 0.6, p.getY(i)));
  g.computeVertexNormals();
  return g;
}

/** Lean the top of the sleeve in toward the neck, so the shoulder slopes instead of puffing up. */
function slope(g, side) {
  const out = g.clone(), p = out.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - side * 0.034 * step(-0.075, 0.03, p.getY(i)));
  out.computeVertexNormals();
  return out;
}

/** Limb i gets its own half of the picture, so left and right can be printed differently. */
function half(g, i) {
  const out = g.clone(), uv = out.attributes.uv;
  for (let k = 0; k < uv.count; k++) uv.setX(k, (uv.getX(k) + i) / 2);
  return out;
}

const PARTS = {
  torso: dip(loft([
    [0.612, 0.06, 0.066, -0.01], [0.6, 0.071, 0.088, -0.011], [0.582, 0.084, 0.128, -0.012], [0.556, 0.097, 0.176, -0.01], [0.52, 0.108, 0.204, -0.005],
    [0.46, 0.12, 0.209, 0], [0.38, 0.124, 0.198, 0.004], [0.27, 0.114, 0.178, 0.002], [0.15, 0.109, 0.17, 0], [0.04, 0.121, 0.182, 0], [-0.05, 0.136, 0.2, 0],
    [-0.092, 0.139, 0.204, 0], [-0.094, 0.131, 0.196, 0], [-0.07, 0.125, 0.19, 0],
  ], 40, 3, CHEST, { square: 0.9, wave: hang(0.2, -0.09, 5, 0.0055) })),
  collar: dip(loft([[0.604, 0.057, 0.0625, -0.01], [0.617, 0.0585, 0.064, -0.01], [0.619, 0.0625, 0.069, -0.01], [0.607, 0.0685, 0.0815, -0.0105], [0.598, 0.0745, 0.0985, -0.011]], 32, 3)),
  sleeve: loft([
    [0.03, 0.004, 0.004], [0.024, 0.032, 0.026], [0.006, 0.05, 0.042], [-0.025, 0.061, 0.052], [-0.07, 0.066, 0.058], [-0.13, 0.068, 0.061], [-0.198, 0.073, 0.067],
    [-0.215, 0.074, 0.068], [-0.216, 0.068, 0.062], [-0.19, 0.062, 0.056],
  ], 22, 3, null, { wave: hang(-0.05, -0.21, 4, 0.004, 0.8) }),
  cuff: loft([[-0.196, 0.0738, 0.0678], [-0.218, 0.0752, 0.0692]], 22, 1, null, { wave: hang(-0.05, -0.21, 4, 0.004, 0.8) }),
  band: loft([[-0.1, 0.0695, 0.0615], [-0.103, 0.0715, 0.0635], [-0.15, 0.0735, 0.0665], [-0.153, 0.0715, 0.0645]], 22, 1, null, { wave: hang(-0.05, -0.21, 4, 0.004, 0.8) }),
  arm: loft([
    [-0.05, 0.03, 0.027], [-0.12, 0.05, 0.044], [-0.19, 0.051, 0.044, 0.003], [-0.255, 0.042, 0.038], [-0.3, 0.039, 0.039], [-0.345, 0.046, 0.042, 0.003],
    [-0.4, 0.043, 0.037, 0.004], [-0.48, 0.032, 0.026, 0.002], [-0.535, 0.026, 0.021], [-0.56, 0.023, 0.018],
  ], 16, 3, ARM),
  strap: loft([[0.03, 0.03, 0.022], [0.026, 0.034, 0.026], [-0.004, 0.036, 0.026], [-0.008, 0.032, 0.022]], 16, 2),
  pelvis: loft([[0.06, 0.09, 0.14], [0, 0.108, 0.165], [-0.08, 0.116, 0.17], [-0.14, 0.08, 0.13], [-0.165, 0.004, 0.02]], 20),
  shorts: loft([
    [0.07, 0.06, 0.062], [0.02, 0.098, 0.09], [-0.09, 0.115, 0.104], [-0.19, 0.12, 0.11], [-0.285, 0.124, 0.114], [-0.3, 0.125, 0.115], [-0.301, 0.116, 0.106], [-0.27, 0.108, 0.098],
  ], 26, 3, [[-0.1, -0.02, 0, 0.09, 0.014], [0.12, -0.15, 0, 0.1, 0.004]], { wave: hang(-0.06, -0.29, 4, 0.0055, 0.5) }),
  leg: loft([
    [-0.05, 0.085, 0.08], [-0.15, 0.09, 0.082, 0.005], [-0.25, 0.081, 0.073, 0.006], [-0.35, 0.064, 0.059, 0.002], [-0.41, 0.056, 0.054, 0.003],
    [-0.45, 0.054, 0.052, 0.002], [-0.49, 0.05, 0.048, 0], [-0.53, 0.047, 0.044, -0.003],
  ], 18, 3, LEG),
  sock: loft([[-0.055, 0.057, 0.0525, -0.003], [-0.09, 0.059, 0.053, -0.006], [-0.14, 0.061, 0.055, -0.011], [-0.2, 0.055, 0.05, -0.01], [-0.29, 0.042, 0.039, -0.004], [-0.36, 0.036, 0.034], [-0.42, 0.04, 0.034, 0.002], [-0.445, 0.02, 0.02]], 16, 2, CALF),
  sockTop: loft([[-0.05, 0.056, 0.0515, -0.002], [-0.056, 0.0605, 0.056, -0.003], [-0.09, 0.0625, 0.0565, -0.006], [-0.096, 0.058, 0.052, -0.006]], 18, 2),
  boot: boot(),
  sole: sole(),
  neck: loft([[0.11, 0.048, 0.046, 0.0], [0.05, 0.049, 0.049, -0.002], [-0.01, 0.054, 0.058, -0.005], [-0.045, 0.058, 0.075, -0.009], [-0.075, 0.062, 0.1, -0.012]], 20, 3, [[0.038, 0.02, 0.028, 0.03, 0.005], [0.05, 0.035, 0, 0.012, 0.003]]),
};
export const BUN = new THREE.SphereGeometry(0.042, 12, 10);

// ---------------------------------------------------------------- skeleton
/** name: [parent, x, y, z] in the parent's space. Limb 0 is the left one. */
export const BONES = {
  hips: [null, 0, 0.95, 0], waist: ['hips', 0, 0.1, 0], chest: ['waist', 0, 0.17, 0], neck: ['chest', 0, 0.35, 0], head: ['neck', 0, 0.136, 0],
};
[-1, 1].forEach((side, i) => Object.assign(BONES, {
  [`arm${i}`]: ['chest', 0, 0.26, side * 0.19], [`elbow${i}`]: [`arm${i}`, 0, -0.3, 0], [`hand${i}`]: [`elbow${i}`, 0, -0.245, 0],
  [`leg${i}`]: ['hips', 0, -0.06, side * 0.092], [`knee${i}`]: [`leg${i}`, 0, -0.44, 0], [`foot${i}`]: [`knee${i}`, 0, -0.41, 0], [`toe${i}`]: [`foot${i}`, 0.1, -0.05, 0],
}));
const NAMES = Object.keys(BONES);
const at = (name) => { const [parent, x, y, z] = BONES[name]; const p = parent ? at(parent) : [0, 0, 0]; return [p[0] + x, p[1] + y, p[2] + z]; };

/**
 * One skinned geometry from many parts. Each part: [slot, geometry, bone whose
 * space it is modelled in, weights(x, y, z) => [[bone, weight], ...], offset,
 * shade(x, y, z) => brightness or [r, g, b]].
 * Parts that share a slot share a material.
 */
export function skinned(parts, slots) {
  const pos = [], nor = [], uv = [], col = [], si = [], sw = [], idx = [];
  const out = new THREE.BufferGeometry();
  slots.forEach((slot, m) => {
    const start = idx.length;
    for (const [s, g, bone, weights, off = [0, 0, 0], shade = null] of parts) {
      if (s !== slot) continue;
      const base = pos.length / 3, [ox, oy, oz] = at(bone);
      const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
      for (let i = 0; i < P.count; i++) {
        const x = P.getX(i) + off[0], y = P.getY(i) + off[1], z = P.getZ(i) + off[2];
        pos.push(x + ox, y + oy, z + oz); nor.push(N.getX(i), N.getY(i), N.getZ(i)); uv.push(U.getX(i), U.getY(i));
        const c = shade ? shade(x, y, z) : 1;
        if (Array.isArray(c)) col.push(...c); else col.push(c, c, c);
        const w = weights(x, y, z);
        for (let k = 0; k < 4; k++) { si.push(w[k] ? NAMES.indexOf(w[k][0]) : 0); sw.push(w[k] ? w[k][1] : 0); }
      }
      if (g.index) for (const i of g.index.array) idx.push(base + i);
      else for (let i = 0; i < P.count; i++) idx.push(base + i);
    }
    out.addGroup(start, idx.length - start, m);
  });
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  out.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  out.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  out.setIndex(idx);
  return out;
}

const all = (bone) => () => [[bone, 1]];
const blend = (a, b, t) => [[a, 1 - t], [b, t]];
const shirt = (x, y, z) => {
  const low = 1 - step(-0.03, 0.13, y), high = step(0.14, 0.34, y);
  const arm = 0.45 * step(0.13, 0.2, Math.abs(z)) * step(0.36, 0.5, y); // the shoulder goes with the arm
  return [['hips', low], ['chest', high * (1 - arm)], ['waist', Math.max(0, 1 - low - high)], [z < 0 ? 'arm0' : 'arm1', high * arm]];
};

// Soft shade where parts meet and light does not reach, and warmer skin over
// the joints. Without it everyone looks like a plastic figure.
const spot = (d2, size) => Math.exp(-d2 / (size * size));
const warm = (k, w) => [k * (1 + 0.1 * w), k * (1 - 0.13 * w), k * (1 - 0.16 * w)];
const SHADE = {
  torso: (x, y, z) => (1 - 0.5 * spot((Math.abs(z) - 0.2) ** 2 + ((y - 0.4) * 0.7) ** 2, 0.06)) * (1 - 0.12 * step(0.1, 0.0, y) * (1 - step(0, -0.06, y))),
  neck: (x, y) => (1 - 0.74 * step(-0.07, -0.008, y - BONES.head[2] - jaw(x)) * step(-0.05, 0.02, x)) * // the shadow of the jaw
    (1 - 0.35 * step(0.0, -0.03, y)),
  head: (x, y, z) => { const [rx, rz, cx] = headAt(y); return 1 - 0.72 * step(0.99, 0.8, Math.hypot((x - cx) / rx, z / rz)) * step(-0.02, -0.04, y); }, // under the jaw
  shorts: (side) => (x, y, z) => (1 - 0.45 * step(-0.075, 0, y)) * (1 - 0.4 * spot((z * side + 0.1) ** 2 + ((y + 0.12) * 0.5) ** 2, 0.06)),
  sleeve: (side) => (x, y, z) => 1 - 0.42 * step(0.03, -0.06, z * side) * step(0, -0.08, y),
  arm: (side) => (x, y, z) => warm((1 - 0.5 * step(-0.275, -0.2, y)) * (1 - 0.16 * step(0.02, -0.04, z * side)), spot((y + 0.31) ** 2 + (x + 0.04) ** 2, 0.05)),
  leg: (side) => (x, y, z) => warm((1 - 0.6 * step(-0.36, -0.27, y)) * (1 - 0.2 * step(0.02, -0.06, z * side)) * (1 - 0.2 * spot((y + 0.45) ** 2 + (x + 0.055) ** 2, 0.04)), 0.6 * spot((y + 0.44) ** 2 + (x - 0.06) ** 2, 0.04)),
  sock: (x, y) => 1 - 0.3 * step(-0.35, -0.42, y),
  boot: (x, y) => 1 - 0.3 * step(-0.02, -0.055, y),
};
const upper = [
  ['shirt', PARTS.torso, 'hips', shirt, undefined, SHADE.torso], ['trim', PARTS.collar, 'hips', all('chest')],
  ['skin', PARTS.neck, 'neck', (x, y) => blend('chest', 'neck', step(-0.05, 0.03, y)), undefined, SHADE.neck],
  ['band', PARTS.band, 'arm0', all('arm0')],
];
const lower = [['pelvis', PARTS.pelvis, 'hips', all('hips'), undefined, () => 0.6]];
[-1, 1].forEach((side, i) => {
  upper.push(
    ['skin', ear(side), 'head', all('head'), [-0.01, -0.003, side * 0.081], () => warm(0.95, 0.5)],
    ['sleeve', half(slope(PARTS.sleeve, side), i), `arm${i}`, (x, y) => blend('chest', `arm${i}`, 0.55 + 0.45 * step(0.02, -0.07, y)), [0, 0, side * -0.004], SHADE.sleeve(side)],
    ['cuff', PARTS.cuff, `arm${i}`, all(`arm${i}`), [0, 0, side * -0.004], SHADE.sleeve(side)],
    ['arm', PARTS.arm, `arm${i}`, (x, y) => blend(`arm${i}`, `elbow${i}`, step(-0.25, -0.35, y)), undefined, SHADE.arm(side)],
    ['strap', PARTS.strap, `hand${i}`, all(`hand${i}`)],
    ['hand', hand(side), `hand${i}`, all(`hand${i}`), undefined, (x, y, z) => warm(1 - 0.22 * step(0.0, -0.03, z * side), 0.6 * step(-0.07, -0.1, y))],
  );
  lower.push(
    ['shorts', half(PARTS.shorts, i), `leg${i}`, (x, y) => blend('hips', `leg${i}`, step(0.05, -0.12, y)), undefined, SHADE.shorts(side)],
    ['skin', PARTS.leg, `leg${i}`, (x, y) => blend(`leg${i}`, `knee${i}`, step(-0.385, -0.495, y)), undefined, SHADE.leg(side)],
    ['socks', PARTS.sock, `knee${i}`, (x, y) => blend(`knee${i}`, `foot${i}`, step(-0.36, -0.43, y)), undefined, SHADE.sock],
    ['sockTop', PARTS.sockTop, `knee${i}`, all(`knee${i}`)],
    ['boots', PARTS.boot, `foot${i}`, (x) => blend(`foot${i}`, `toe${i}`, step(0.075, 0.125, x)), undefined, SHADE.boot],
    ['sole', PARTS.sole, `foot${i}`, (x) => blend(`foot${i}`, `toe${i}`, step(0.075, 0.125, x))],
  );
});
export const UPPER_SLOTS = ['shirt', 'sleeve', 'cuff', 'trim', 'arm', 'hand', 'skin', 'face', 'band', 'strap'];
export const LOWER_SLOTS = ['shorts', 'pelvis', 'skin', 'socks', 'sockTop', 'boots', 'sole'];
const uppers = [];
/** The upper body with one of the HEADS on it. */
export const upperWith = (i) => (uppers[i] ||= skinned([...upper, ['face', head(HEADS[i]), 'head', all('head'), undefined, SHADE.head]], UPPER_SLOTS));
export const LOWER = skinned(lower, LOWER_SLOTS);
