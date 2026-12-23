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
  [0.055, 0.1025, 0.0785, -0.01], [0.02, 0.104, 0.0785, -0.008], [-0.01, 0.099, 0.0758, -0.004], [-0.03, 0.093, 0.0725, 0.001],
  [-0.048, 0.087, 0.0685, 0.006], [-0.06, 0.083, 0.0645, 0.008], [-0.072, 0.077, 0.0575, 0.0115], [-0.086, 0.067, 0.046, 0.0175], [-0.098, 0.057, 0.0345, 0.0225], [-0.107, 0.048, 0.027, 0.0245],
];
export const HEAD_TOP = 0.13, HEAD_BOTTOM = -0.107;
/** The edge of the jaw, x metres in front of the ears: rising from the chin to the corner below the ear, then nearly level to the back of the neck. */
const CHIN = 0.072, CORNER = -0.012;
const jaw = (x) => (x > CORNER ? -0.102 + 0.053 * Math.min(1, Math.max(0, (CHIN - x) / (CHIN - CORNER))) ** 0.76 : Math.min(-0.045, -0.049 + (CORNER - x) * 0.5));
const PROFILE = rowsOf(HEAD, 12);
/** Not everyone has the same head: wider or narrower at the jaw and the cheeks, a longer or stronger chin, a broader nose. */
export const HEADS = [
  { jaw: 0, long: 0, chin: 2 }, // square
  { jaw: -0.07, long: 0.05, chin: 3, cheek: -0.03 }, // long
  { jaw: 0.01, long: -0.02, chin: 0, cheek: 0.02, nose: 0.25 }, // heavy
  { jaw: -0.08, long: 0.02, chin: 4, cheek: 0.04 }, // high cheekbones, pointed chin
  { jaw: 0, long: 0.04, chin: 4, nose: 0.15 }, // big jaw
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
function relief(y, z, shape) {
  const s = Math.abs(z), at = (sy, sz, ry, rz, k) => k * hill(y - sy, ry) * hill(s - sz, rz);
  // The nose: from between the brows out to the tip, then sharply back under.
  const down = Math.max(0, Math.min(1, (26 - y) / 46)), under = Math.max(0, Math.min(1, (y + 34) / 10));
  const ridge = (2 + 16 * down ** 1.25) * under * under * (3 - 2 * under) * (y < 26 ? 1 : 0) * Math.min(1, (26 - y) / 10);
  const wide = (6.5 + 4 * down ** 3) * (1 + (shape.nose || 0));
  return ridge * hill(s, wide) + at(-24, 11.5, 5.5, 5, 4.5) // nose, nostrils
    + at(10, 32, 11, 17, -5.5) + at(8, 31.5, 7, 11, 3.2) + at(27, 24, 7, 22, 2.6) // sockets, eyes, brow
    + at(-46, 0, 15, 24, 2.4) + at(-48, 5, 3.6, 13, 2.2) + at(-57.5, 0, 4.2, 13, 3) + at(-69, 0, 6.5, 19, -2.6) + at(-87, 0, 11, 16, 7.6 + shape.chin * 0.35) // mouth, lips, the dip under them, a round chin
    + at(-15, 50, 16, 19, 2.4) + at(-40, 44, 18, 18, 0.8); // cheekbones, and full cheeks below them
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

/** Hair needs a high skull under it. With nothing on top the forehead would be huge: lower, and less of it at the back. */
function bare([x, y, z, v]) {
  const d = Math.max(0, y - 0.024);
  const k = 0.14 * step(-0.005, 0.135, y); // and round on top
  return [x * (1 - k - (x < 0 ? 0.08 * step(-0.05, 0.03, y) : 0)), y - (0.3 * d * d) / (d + 0.018), z * (1 - k), v];
}

function head(shape = HEADS[0], bald = false) {
  const normal = ([x, y, z, v]) => [x, y + Math.min(0, y + 0.045) * shape.long, z * (1 + shape.jaw * step(-0.02, -0.065, y) * step(-0.04, 0.02, x) + (shape.cheek || 0) * hill(y + 0.013, 0.03) * step(-0.01, 0.035, x)), v];
  const fit = bald ? (p) => bare(normal(p)) : normal;
  const ys = [], low = -0.024, down = 26, under = [0.03, 0.1, 0.28, 0.6, 1];
  for (let i = 0; i < 12; i++) ys.push(0.13 - 0.082 * (i / 12) ** 1.8);
  for (let y = 0.048; y > low; y -= 0.0033) ys.push(y);
  const upper = ys.length, v = (y) => (y - HEAD_BOTTOM) / (HEAD_TOP - HEAD_BOTTOM);
  // From the cheeks down the rows bend to follow the jaw, so its edge is a clean line. Then in under it, to the neck.
  const edge = Array.from({ length: 97 }, (_, s) => {
    const t = paintAngle(s / 96);
    let y = -0.08;
    for (let k = 0; k < 12; k++) y += (jaw(skull(y, t, shape)[0]) - y) * 0.5;
    return y + (-0.104 - y) * step(-0.12, 0.6, -Math.cos(t)); // from below the ears on, the skull runs down into the neck
  });
  const g = grid(upper + down + under.length, 96, (r, u) => {
    const t = paintAngle(u), bottom = edge[Math.round(u * 96)];
    if (r < upper) return fit([...skull(ys[r], t, shape), v(ys[r])]);
    const k = Math.min(1, (r - upper) / (down - 1)), y = low + (bottom - low) * (1 - (1 - k) ** 1.25), p = skull(y, t, shape);
    const nx = -0.003 + Math.cos(t) * 0.036, nz = -Math.sin(t) * 0.036, round = 0.4 * step(0.3, 1.25, k) ** 1.4; // the edge of the jaw is rounded off
    p[0] += (nx - p[0]) * round; p[2] += (nz - p[2]) * round;
    const nape = step(-0.42, 0.22, -Math.cos(t)) * step(0, 0.66, k), sink = 0.006 * step(0.72, 1, k); // from the corner of the jaw on it runs smoothly into the neck
    p[0] += (-0.0157 + Math.cos(t) * (0.0538 - sink) - p[0]) * nape; p[2] += (-Math.sin(t) * (0.0552 - sink) - p[2]) * nape;
    if (r < upper + down) return fit([...p, v(y)]);
    const i = under[r - upper - down];
    return fit([p[0] + (nx - p[0]) * i, y - 0.0022 * Math.sin(Math.min(1, i * 3) * Math.PI / 2) + 0.016 * i * i, p[2] + (nz - p[2]) * i, v(y)]);
  });
  // Where it lies on the neck it is lit like the neck, so the join does not show.
  const n = g.attributes.normal, q = new THREE.Vector3(), out = new THREE.Vector3();
  for (let i = 0; i < n.count; i++) {
    const t = paintAngle((i % 97) / 96), k = (Math.floor(i / 97) - upper) / (down - 1), w = step(-0.4, 0.15, -Math.cos(t)) * step(0.1, 0.6, k);
    if (w) { q.fromBufferAttribute(n, i).lerp(out.set(Math.cos(t), 0, -Math.sin(t)), w).normalize(); n.setXYZ(i, q.x, q.y, q.z); }
  }
  return g;
}
function ear(side) {
  const rim = new THREE.TorusGeometry(0.0185, 0.0052, 6, 16), bowl = new THREE.SphereGeometry(0.0185, 12, 8), lobe = new THREE.SphereGeometry(0.0095, 10, 8);
  rim.scale(0.74, 1.28, 1); bowl.scale(0.74, 1.25, 0.22); lobe.scale(0.95, 1.2, 0.5); lobe.translate(0.004, -0.019, 0);
  const g = merge([rim, bowl, lobe]);
  g.rotateZ(-0.12); g.rotateY(side * 0.42);
  return g;
}

/** Where the hair starts at angle `a` round the head: lower in the middle, back at the temples. Behind the ears it comes down between `nape` (how far round to the back). */
export function hairline({ front = 0.075, side = 0.0, back = -0.05, nape = [0.18, 0.5] }, a) {
  const f = Math.sin(a); // 1 front, 0 sides, -1 back
  const line = f > 0 ? side + (front - 0.009 - side) * Math.min(1, f * 1.7) ** 1.5 : side + (back - side) * step(nape[0], nape[1], -f);
  return line + 0.008 * Math.exp(-(((f - 0.78) / 0.12) ** 2)) + (Math.sin(a * 31) + Math.sin(a * 47 + 1)) * 0.0011;
}
/** Hair close to the head: a shell over the skull down to the hairline. The locks grow on top of it. */
function shell(style, small) {
  const { thick, sides = thick } = style, rows = small ? 8 : 18, seg = small ? 20 : 56;
  return grid(rows, seg, (r, u) => {
    const a = u * Math.PI * 2, f = Math.sin(a), line = hairline({ ...style, ...style.cut }, a) + (style.locks || style.flow ? 0.003 : 0), t = r / (rows - 1);
    const y = HEAD_TOP - (HEAD_TOP - line) * t ** 1.9, [rx, rz, cx] = scalpAt(y, f);
    // Grow straight out of the skull, so thick hair stays round.
    const up = Math.max(0, Math.min(1, y / HEAD_TOP)) ** 1.6, out = Math.sqrt(1 - up * up);
    const k = Math.max(0.001, (sides + (thick - sides) * Math.max(0, Math.min(1, (y - 0.02) / 0.07))) * Math.min(1, (1 - t) * 4 + 0.1)); // thin out at the hairline
    return [cx + boxy(f) * (rx + k * out), y + k * up, boxy(Math.cos(a)) * (rz + k * out), style.locks || style.flow ? 0.12 : 1 - t];
  });
}
/** The head under the hair at height y: it follows the head in to the neck. */
function scalpAt(y, f) {
  if (f >= 0) return headAt(y);
  return headAt(y).map((v, i) => (i < 2 && y < -0.02 ? Math.max(v, 0.054) : v));
}
const MID = new THREE.Vector3(-0.012, 0.03, 0);
/** The point of the scalp seen from the middle of the head in direction d. */
function scalp(d) {
  let near = 0, far = 0.4;
  for (let i = 0; i < 14; i++) {
    const k = (near + far) / 2, x = MID.x + d.x * k, y = MID.y + d.y * k, [rx, rz, cx] = scalpAt(y, x + 0.01);
    if (y < HEAD_TOP && Math.abs((x - cx) / rx) ** (2 / BOXY) + Math.abs((d.z * k) / rz) ** (2 / BOXY) < 1) near = k; else far = k;
  }
  return d.clone().multiplyScalar(near).add(MID);
}
/** Locks of hair: tapered, ridged strands that start all over the scalp and are combed along it. */
function locks(style) {
  const { count, length, width, rise, tip = 0, messy = 0, steps = 5, comb } = style.locks;
  const pos = [], nor = [], uv = [], idx = [];
  let seed = 7;
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, any = () => random() * 2 - 1;
  const d = new THREE.Vector3(), n = new THREE.Vector3(), side = new THREE.Vector3(), q = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    // Spread evenly over a ball, and keep the ones that land inside the hairline.
    const h = 1 - (2 * (i + 0.5)) / count, a = i * 2.39996 + any() * 0.12, r = Math.sqrt(1 - h * h);
    let p = scalp(v.set(Math.sin(a) * r, h, Math.cos(a) * r));
    const over = p.y - hairline({ ...style, ...style.cut }, Math.atan2(p.x + 0.01, p.z)) - 0.001;
    if (over < 0) continue;
    const near = style.cut && p.x < 0.05 ? Math.min(1, over / 0.03) : 1; // shorter and flatter towards the shaved sides
    const long = length * (0.75 + random() * 0.5) * (0.4 + 0.6 * near), wide = width * (0.75 + random() * 0.5), lift = rise * (0.6 + random() * 0.8) * (0.2 + 0.8 * near), stand = tip * random() * near;
    const turn = any() * messy, lean = any() * messy, u = random() * 0.85, first = pos.length / 3;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps, [rx, rz, cx] = scalpAt(p.y, p.x + 0.01);
      n.set((p.x - cx) / rx ** 2, p.y > 0.03 ? (p.y - 0.03) / 0.01 : 0, p.z / rz ** 2).normalize();
      comb(p, d); d.normalize(); d.x += turn; d.z += lean; d.addScaledVector(n, -d.dot(n)).normalize();
      side.crossVectors(d, n);
      const w = wide * Math.min(1, 0.6 + t * 1.5) * (1 - 0.5 * t ** 3) + 0.0003, up = style.thick * (style.cut ? 0.3 + 0.3 * near : 0.6) + lift * Math.sin(Math.min(1, t * 1.5) * Math.PI * 0.62) + stand * t * t;
      q.copy(p).addScaledVector(n, up);
      for (const [k, high] of [[-1, 0], [0, 0.3], [1, 0]]) {
        pos.push(q.x + side.x * w * k + n.x * w * high, q.y + side.y * w * k + n.y * w * high, q.z + side.z * w * k + n.z * w * high);
        v.copy(n).addScaledVector(side, k * 0.22).normalize(); nor.push(v.x, v.y, v.z);
        uv.push(u + (k + 1) * (0.012 + wide * 9), 0.12 + t * 0.86);
      }
      if (s) for (const o of [0, 1]) { const b = first + (s - 1) * 3 + o; idx.push(b, b + 1, b + 3, b + 1, b + 4, b + 3); }
      v.copy(p).addScaledVector(d, long / steps).sub(MID).normalize();
      p = scalp(v);
    }
  }
  const g = new THREE.BufferGeometry();
  for (const [name, list, size] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2]]) g.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
  g.setIndex(idx);
  return g;
}
/** Dreads: ropes that grow out of the top of the head, fall down over the sides and rest on the head. */
function dreads(style, small) {
  const { count, length, thick } = style.dreads, STEPS = 14, ROUND = small ? 3 : 7;
  const pos = [], nor = [], idx = [], uv = [];
  let seed = 11;
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, any = () => random() * 2 - 1;
  const v = new THREE.Vector3(), d = new THREE.Vector3(), a1 = new THREE.Vector3(), a2 = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    const h = 1 - (2 * (i + 0.5)) / count, a = i * 2.39996 + any() * 0.1, r = Math.sqrt(1 - h * h);
    const p = scalp(v.set(Math.sin(a) * r, h, Math.cos(a) * r));
    if (p.y < hairline({ ...style, ...style.cut }, Math.atan2(p.x + 0.01, p.z)) + 0.004) continue;
    // Off the forehead they go back and to the side; everywhere else straight out from the middle.
    const front = step(-0.02, 0.05, p.x), fat = thick * (0.85 + random() * 0.3), step1 = (length * (0.8 + random() * 0.35 + 0.5 * front)) / STEPS, u = random() * 0.8, first = pos.length / 3, knot = random() * 9;
    d.set(p.x * (1 - front) - 0.06 * front, 0.03 + 0.05 * front, p.z + p.z * 0.4 * front).normalize();
    d.x += any() * 0.25; d.z += any() * 0.25;
    for (let s = 0; s <= STEPS; s++) {
      const t = s / STEPS, w = fat * (1 + 0.13 * Math.sin(s * 2.3 + knot)) * Math.sqrt(Math.max(0.02, 1 - Math.max(0, (t - 0.8) / 0.2) ** 2));
      a1.set(d.z, 0, -d.x); if (a1.lengthSq() < 1e-4) a1.set(1, 0, 0); a1.normalize(); a2.crossVectors(d, a1).normalize();
      for (let k = 0; k <= ROUND; k++) {
        const b = (k / ROUND) * Math.PI * 2, c = Math.cos(b) * w, e = Math.sin(b) * w;
        pos.push(p.x + a1.x * c + a2.x * e, p.y + a1.y * c + a2.y * e, p.z + a1.z * c + a2.z * e);
        nor.push((a1.x * c + a2.x * e) / w, (a1.y * c + a2.y * e) / w, (a1.z * c + a2.z * e) / w);
        uv.push(u + (k / ROUND) * 0.12, 0.3 + t * 0.6);
        if (s && k) { const o = first + s * (ROUND + 1) + k; idx.push(o - ROUND - 2, o, o - 1, o - ROUND - 2, o - ROUND - 1, o); }
      }
      if (front > 0.3 && p.x > -0.03) d.x -= 0.5; else d.y -= 0.55; // swept back over the top; then they are heavy
      d.normalize();
      a1.copy(p); p.addScaledVector(d, s >= STEPS - 2 ? step1 * 0.35 : step1); // rounded at the end
      // Out of the head again, and along it.
      v.copy(p).sub(MID); const far = v.length(), skin = scalp(v.normalize()).sub(MID).length() + fat * 0.9;
      if (far < skin) { p.copy(MID).addScaledVector(v, skin); d.copy(p).sub(a1).normalize(); p.copy(a1).addScaledVector(d, step1); }
      if (p.x > 0.04 && p.y < 0.075) p.x = 0.04; // not over the face
    }
  }
  const g = new THREE.BufferGeometry();
  for (const [name, list, size] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2]]) g.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
  g.setIndex(idx);
  return g;
}
/**
 * Long hair, combed back off the forehead from a parting in the middle: over
 * the top, behind the ears and down to the collar, where the ends turn out.
 */
function flow(style, small) {
  const { count, width, end } = style.flow, STEPS = small ? 5 : 12, H = 0.007;
  const pos = [], nor = [], uv = [], idx = [];
  let seed = 5;
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, any = () => random() * 2 - 1;
  const v = new THREE.Vector3(), d = new THREE.Vector3(), w = new THREE.Vector3(), n = new THREE.Vector3(), side = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    const h = 1 - (2 * (i + 0.5)) / count, a = i * 2.39996 + any() * 0.12, r = Math.sqrt(1 - h * h);
    const p = scalp(v.set(Math.sin(a) * r, h, Math.cos(a) * r));
    if (p.y < hairline(style, Math.atan2(p.x + 0.01, p.z)) + 0.001) continue;
    const s = Math.sign(p.z || any()), layer = random(), stop = end + any() * 0.017 + 0.014 * layer, wave = Math.floor(random() * 5) * 1.3 + any() * 0.25, front = step(-0.03, 0.05, p.x), path = [p.clone()];
    d.set(-0.45, 0.7 * front, s * 0.42 * front + any() * 0.35 * (1 - front)).normalize();
    for (let k = 0; k < 70 && p.y > stop; k++) {
      const z = Math.abs(p.z), low = step(0.03, -0.01, p.y), behind = step(-0.02, -0.09, p.x), beside = step(0.045, 0.074, z);
      w.set(-1 + 0.95 * behind + 0.6 * low, -0.12 - 1.7 * behind - 0.4 * beside - 1.6 * low, s * 0.36 * (1 - beside) * step(-0.01, 0.05, p.x) - 1.6 * p.z * behind * step(0.03, 0.08, p.y) + 0.2 * Math.sin(k * 0.3 + wave)).normalize(); // in soft waves
      d.lerp(w, 0.3).normalize();
      const left = p.y - stop; // the ends turn out
      if (left < 0.03) { d.x -= 0.3 * behind; d.z += s * 0.16; }
      p.addScaledVector(d, H);
      if (p.y > 0.02) { // over the head, a little above it
        v.copy(p).sub(MID); const far = v.length(), skin = scalp(v.normalize()).sub(MID).length() + style.thick + (0.003 + 0.0085 * layer + 0.004 * front * layer * Math.sin(Math.min(1, k / 12) * Math.PI)) * Math.min(1, k / 5);
        p.copy(MID).addScaledVector(v, far < skin ? skin : far + (skin - far) * 0.4);
      } else { // down the neck
        const [rx, rz, cx] = scalpAt(p.y, -1), gap = 0.006 + 0.012 * layer, e = Math.hypot((p.x - cx) / (rx + gap), p.z / (rz + gap)), to = e < 1 ? 1 / e : 1 + (1 / e - 1) * 0.12;
        p.x = cx + (p.x - cx) * to; p.z *= to;
      }
      if (p.y < 0.035 && z > 0.05 && p.x > -0.03) p.x += (-0.03 - p.x) * 0.5; // tucked behind the ear
      path.push(p.clone());
    }
    const u = random() * 0.85, wide = width * (0.7 + random() * 0.6), first = pos.length / 3;
    for (let k = 0; k <= STEPS; k++) {
      const t = k / STEPS, at = t * (path.length - 1), j = Math.min(path.length - 2, Math.floor(at));
      if (j < 0) break;
      const q = v.copy(path[j]).lerp(path[j + 1], at - j);
      d.copy(path[Math.min(path.length - 1, j + 2)]).sub(path[Math.max(0, j - 1)]).normalize();
      n.set(q.x - MID.x, q.y > 0.03 ? (q.y - 0.03) * 1.2 : 0, q.z); n.addScaledVector(d, -d.dot(n)).normalize();
      side.crossVectors(d, n);
      const across = wide * Math.min(1, 0.6 + t * 2) * (1 - 0.45 * t ** 4);
      for (const [c, high] of [[-1, 0], [0, 0.3], [1, 0]]) {
        pos.push(q.x + (side.x * c + n.x * high) * across, q.y + (side.y * c + n.y * high) * across, q.z + (side.z * c + n.z * high) * across);
        w.copy(n).addScaledVector(side, c * 0.3).normalize(); nor.push(w.x, w.y, w.z);
        uv.push(u + (c + 1) * (0.012 + wide * 7), 0.12 + t * 0.84);
      }
      if (k) for (const o of [0, 1]) { const b = first + (k - 1) * 3 + o; idx.push(b, b + 1, b + 3, b + 1, b + 4, b + 3); }
    }
  }
  const g = new THREE.BufferGeometry();
  for (const [name, list, size] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2]]) g.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
  g.setIndex(idx);
  // What is under it at the back, so that no neck shows through.
  const under = grid(6, small ? 8 : 18, (r, u) => {
    const edge = 0.14 + 0.12 * (r / 5), a = Math.PI * (1 + edge + (1 - 2 * edge) * u), f = Math.sin(a), y = 0.03 + (end + 0.02 - 0.03) * (r / 5), [rx, rz, cx] = scalpAt(y, -1);
    return [cx + boxy(f) * (rx + 0.005), y, boxy(Math.cos(a)) * (rz + 0.005), 0.12];
  });
  return [g, under];
}
/** A small bun at the back of the head, wound from the same strands. */
function bun() {
  const g = new THREE.TorusGeometry(0.0165, 0.0135, 10, 26), at = g.attributes.uv;
  for (let i = 0; i < at.count; i++) at.setXY(i, at.getY(i) * 2 + at.getX(i), 0.35 + 0.3 * Math.sin(at.getX(i) * Math.PI * 2) ** 2);
  g.rotateY(Math.PI / 2); g.translate(-0.126, 0.05, 0);
  const knot = new THREE.SphereGeometry(0.013, 10, 8); knot.translate(-0.13, 0.05, 0);
  const k = knot.attributes.uv; for (let i = 0; i < k.count; i++) k.setY(i, 0.2 + 0.25 * k.getY(i)); // not the thin ends
  return [g, knot];
}

const FADE = { front: 0.075, side: 0.045, back: 0.028 }; // on the short cuts the sides are shaved: painted on, thinner and thinner downwards
export const HAIR = [
  { thick: 0.005, sides: 0.002, cut: FADE, locks: { count: 2600, length: 0.034, width: 0.0044, rise: 0.0045, tip: 0.003, messy: 0.5, steps: 3, comb: (p, d) => { const b = step(-0.05, -0.11, p.x); d.set(1 - 0.9 * b, -0.1 - 1.2 * b, p.z * 3); } } }, // crop, combed forward
  { thick: 0.006, sides: 0.002, front: 0.079, cut: { ...FADE, front: 0.079 }, locks: { count: 2400, length: 0.039, width: 0.0048, rise: 0.007, steps: 4, tip: 0.012, messy: 0.65, comb: (p, d) => { const b = step(-0.05, -0.11, p.x); d.set(0.5 - 0.4 * b, 0.2 - 1.2 * b, 0.8 - 0.5 * b); } } }, // textured top, faded sides
  { thick: 0.005, sides: 0.003, back: -0.045, side: -0.002, bun: true, locks: { count: 1000, length: 0.06, width: 0.0052, rise: 0.003, messy: 0.05, comb: (p, d) => d.set(-0.13 - p.x, 0.05 - p.y, -p.z) } }, // tied back
  { thick: 0.005, sides: 0.003, cut: { front: 0.077, side: 0.034, back: 0.0 }, dreads: { count: 190, length: 0.1, thick: 0.0078 } }, // short dreads over faded sides
  { front: 0.08, side: 0.004, back: -0.042, cut: { front: 0.08, side: 0.04, back: 0.02 }, bald: true }, // nothing at all
  { thick: 0.005, sides: 0.003, front: 0.081, side: 0.012, back: -0.05, flow: { count: 1900, width: 0.0056, end: -0.128 } }, // long and combed back, down to the collar
].map((style) => {
  const grow = (s, small) => merge([shell(s, small), ...(s.locks ? [locks(s)] : []), ...(s.dreads ? [dreads(s, small)] : []), ...(s.bun ? bun() : []), ...(s.flow ? flow(s, small) : [])]);
  const { locks: l, flow: f } = style;
  return { ...style, geo: style.bald ? null : grow(style), far: style.bald ? null : grow({ ...style, locks: l && { ...l, count: Math.round(l.count / 7), width: l.width * 2.3, steps: 2 }, flow: f && { ...f, count: Math.round(f.count / 7), width: f.width * 2.4 } }, true) }; // far: fewer, wider locks, for seen from far away
});

// ---------------------------------------------------------------- hands
/**
 * A hand hanging loose from the wrist: thumb to the front, palm to the body,
 * the fingers a little bent. This is the right one; `side` -1 mirrors it.
 */
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const HAND = (() => {
  const palm = [], digits = [];
  // Each finger, first finger first: where its knuckle is, how it spreads, how long and how thick.
  for (const [x, y, spread, long, w] of [[0.031, -0.094, 0.1, 0.9, 0.0126], [0.0105, -0.1, 0.02, 0.97, 0.0129], [-0.0105, -0.096, -0.05, 0.92, 0.0124], [-0.03, -0.086, -0.13, 0.76, 0.011]]) {
    const at = [V(x, y, 0.003)], bones = [];
    [[0.046, 0.22], [0.03, 0.55], [0.024, 0.8]].forEach(([l, bend], k) => { // each joint bends further in towards the palm
      const b = bend + (x < 0 ? 0.1 : 0);
      at.push(at[k].clone().add(V(Math.sin(spread) * l * long, -Math.cos(b) * l * long, -Math.sin(b) * l * long)));
      bones.push(bone(at[k], at[k + 1], w * (1.06 - k * 0.08), w * (0.98 - k * 0.08)));
    });
    digits.push(bones);
    palm.push(bone(V(x * 0.55, -0.012, 0), at[0], 0.02, 0.0125));
  }
  const t = [V(0.018, -0.022, -0.004), V(0.042, -0.058, -0.014), V(0.054, -0.09, -0.021), V(0.056, -0.116, -0.026)];
  digits.push([bone(t[1], t[2], 0.0148, 0.0137), bone(t[2], t[3], 0.0137, 0.0116)]);
  palm.push(bone(t[0], t[1], 0.0195, 0.0145), bone(V(0, 0.03, 0), V(0, -0.02, 0), 0.0225, 0.0215));
  const flesh = (p) => {
    let hand = 1, d = 1;
    for (const b of palm) hand = melt(hand, near(p, b), 0.026);
    digits.forEach((bones, i) => { let f = 1; for (const b of bones) f = Math.min(f, near(p, b)); d = Math.min(d, melt(f, hand, i === 4 ? 0.026 : 0.013)); });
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
    [0.612, 0.06, 0.066, -0.01], [0.6, 0.071, 0.088, -0.011], [0.582, 0.084, 0.128, -0.012], [0.556, 0.096, 0.172, -0.01], [0.52, 0.105, 0.196, -0.005],
    [0.46, 0.114, 0.198, 0], [0.38, 0.116, 0.185, 0.004], [0.27, 0.105, 0.162, 0.002], [0.15, 0.099, 0.15, 0], [0.04, 0.11, 0.165, 0], [-0.05, 0.124, 0.186, 0],
    [-0.092, 0.128, 0.191, 0], [-0.094, 0.12, 0.184, 0], [-0.07, 0.115, 0.178, 0],
  ], 40, 3, CHEST, { square: 0.9, wave: hang(0.2, -0.09, 5, 0.0055) })),
  collar: dip(loft([[0.604, 0.057, 0.0625, -0.01], [0.617, 0.0585, 0.064, -0.01], [0.619, 0.0625, 0.069, -0.01], [0.607, 0.0685, 0.0815, -0.0105], [0.598, 0.0745, 0.0985, -0.011]], 32, 3)),
  sleeve: loft([
    [0.03, 0.004, 0.004], [0.024, 0.032, 0.026], [0.006, 0.049, 0.041], [-0.025, 0.058, 0.049], [-0.07, 0.063, 0.056], [-0.13, 0.066, 0.06], [-0.198, 0.07, 0.065],
    [-0.215, 0.071, 0.066], [-0.216, 0.065, 0.06], [-0.19, 0.061, 0.056],
  ], 22, 3, null, { wave: hang(-0.05, -0.21, 4, 0.004, 0.8) }),
  cuff: loft([[-0.196, 0.0708, 0.0658], [-0.218, 0.0722, 0.0672]], 22, 1, null, { wave: hang(-0.05, -0.21, 4, 0.004, 0.8) }),
  band: loft([[-0.1, 0.0665, 0.0595], [-0.103, 0.0685, 0.0615], [-0.15, 0.0705, 0.0645], [-0.153, 0.0685, 0.0625]], 22, 1, null, { wave: hang(-0.05, -0.21, 4, 0.004, 0.8) }),
  arm: loft([
    [-0.05, 0.03, 0.027], [-0.12, 0.05, 0.044], [-0.19, 0.051, 0.044, 0.003], [-0.255, 0.042, 0.038], [-0.3, 0.039, 0.039], [-0.345, 0.046, 0.042, 0.003],
    [-0.4, 0.043, 0.037, 0.004], [-0.48, 0.032, 0.026, 0.002], [-0.535, 0.026, 0.021], [-0.56, 0.023, 0.018],
  ], 16, 3, ARM),
  strap: loft([[0.03, 0.03, 0.022], [0.026, 0.034, 0.026], [-0.004, 0.036, 0.026], [-0.008, 0.032, 0.022]], 16, 2),
  pelvis: loft([[0.06, 0.082, 0.125], [0, 0.098, 0.15], [-0.08, 0.108, 0.16], [-0.14, 0.08, 0.13], [-0.165, 0.004, 0.02]], 20),
  shorts: loft([
    [0.07, 0.054, 0.05], [0.02, 0.087, 0.066], [-0.045, 0.098, 0.08], [-0.09, 0.105, 0.09], [-0.19, 0.11, 0.097], [-0.285, 0.113, 0.1], [-0.3, 0.114, 0.101], [-0.301, 0.105, 0.092], [-0.27, 0.098, 0.086],
  ], 26, 3, [[-0.1, -0.02, 0, 0.09, 0.014], [0.12, -0.15, 0, 0.1, 0.004]], { wave: hang(-0.06, -0.29, 4, 0.0055, 0.5) }),
  leg: loft([
    [-0.13, 0.066, 0.06], [-0.17, 0.084, 0.076, 0.004], [-0.2, 0.086, 0.078, 0.005], [-0.25, 0.081, 0.073, 0.006], [-0.35, 0.064, 0.059, 0.002], [-0.41, 0.056, 0.054, 0.003],
    [-0.45, 0.054, 0.052, 0.002], [-0.49, 0.05, 0.048, 0], [-0.53, 0.047, 0.044, -0.003],
  ], 18, 3, LEG),
  sock: loft([[-0.055, 0.057, 0.0525, -0.003], [-0.09, 0.059, 0.053, -0.006], [-0.14, 0.061, 0.055, -0.011], [-0.2, 0.055, 0.05, -0.01], [-0.29, 0.042, 0.039, -0.004], [-0.36, 0.036, 0.034], [-0.42, 0.04, 0.034, 0.002], [-0.445, 0.02, 0.02]], 16, 2, CALF),
  sockTop: loft([[-0.05, 0.056, 0.0515, -0.002], [-0.056, 0.0605, 0.056, -0.003], [-0.09, 0.0625, 0.0565, -0.006], [-0.096, 0.058, 0.052, -0.006]], 18, 2),
  boot: boot(),
  sole: sole(),
  neck: loft([[0.11, 0.05, 0.05, -0.014], [0.05, 0.053, 0.054, -0.016], [-0.01, 0.056, 0.061, -0.013], [-0.045, 0.058, 0.075, -0.009], [-0.075, 0.062, 0.1, -0.012]], 20, 3, [[0.032, 0.015, 0.028, 0.03, 0.004], [0.038, 0.025, 0, 0.012, 0.003]]),
};

// ---------------------------------------------------------------- skeleton
/** name: [parent, x, y, z] in the parent's space. Limb 0 is the left one. */
export const BONES = {
  hips: [null, 0, 0.95, 0], waist: ['hips', 0, 0.1, 0], chest: ['waist', 0, 0.17, 0], neck: ['chest', 0, 0.35, 0], head: ['neck', 0, 0.136, 0],
};
[-1, 1].forEach((side, i) => Object.assign(BONES, {
  [`arm${i}`]: ['chest', 0, 0.26, side * 0.183], [`elbow${i}`]: [`arm${i}`, 0, -0.3, 0], [`hand${i}`]: [`elbow${i}`, 0, -0.245, 0],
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

/**
 * The same skinned shape with far fewer triangles, for people far away: points
 * within `size` metres of each other become one. `skip`: slots nobody misses from there. `plain`: only the shape matters, no colours.
 */
export function simpler(g, size, skip = [], plain = false) {
  const { position: P, normal: N, uv: U, color: C, skinIndex: I, skinWeight: W } = g.attributes, src = g.index.array;
  const pts = [], idx = [], out = new THREE.BufferGeometry();
  const whole = !g.groups.length;
  for (const { start, count, materialIndex } of whole ? [{ start: 0, count: src.length, materialIndex: 0 }] : g.groups) {
    if (skip.includes(materialIndex)) continue;
    const seen = new Map(), first = idx.length;
    const point = (i) => {
      const key = [P.getX(i) / size, P.getY(i) / size, P.getZ(i) / size, ...(plain ? [] : [U.getX(i) * 8, C.getX(i) * 6, C.getY(i) * 6]), I.getX(i)].map(Math.round).join();
      let p = seen.get(key);
      if (!p) { seen.set(key, p = { i, at: pts.length, n: 0, used: new Set(), v: [0, 0, 0, 0, 0, 0, 0, 0, 0] }); pts.push(p); }
      if (!p.used.has(i)) { p.used.add(i); p.n++; [P, N, C].forEach((a, k) => { p.v[k * 3] += a.getX(i); p.v[k * 3 + 1] += a.getY(i); p.v[k * 3 + 2] += a.getZ(i); }); }
      return p.at;
    };
    for (let i = start; i < start + count; i += 3) { const [a, b, c] = [src[i], src[i + 1], src[i + 2]].map(point); if (a !== b && b !== c && a !== c) idx.push(a, b, c); }
    if (!whole) out.addGroup(first, idx.length - first, materialIndex);
  }
  const put = (name, size1, of, Type = Float32Array) => { const list = new Type(pts.length * size1); pts.forEach((p, k) => of(p).forEach((v, j) => { list[k * size1 + j] = v; })); out.setAttribute(name, new THREE.BufferAttribute(list, size1)); };
  put('position', 3, (p) => p.v.slice(0, 3).map((v) => v / p.n));
  put('normal', 3, (p) => { const l = Math.hypot(p.v[3], p.v[4], p.v[5]); if (l < 0.05) return [N.getX(p.i), N.getY(p.i), N.getZ(p.i)]; return p.v.slice(3, 6).map((v) => v / l); });
  put('color', 3, (p) => p.v.slice(6).map((v) => v / p.n));
  put('uv', 2, ({ i }) => [U.getX(i), U.getY(i)]);
  put('skinIndex', 4, ({ i }) => [I.getX(i), I.getY(i), I.getZ(i), I.getW(i)], Uint16Array);
  put('skinWeight', 4, ({ i }) => [W.getX(i), W.getY(i), W.getZ(i), W.getW(i)]);
  out.setIndex(idx);
  return out;
}
/** All of someone in one simple piece, only to throw a shadow. */
export function caster(parts, size) {
  const small = parts.map((g) => simpler(g, size, [], true)), out = new THREE.BufferGeometry(), idx = [];
  let base = 0;
  for (const g of small) { for (const i of g.index.array) idx.push(base + i); base += g.attributes.position.count; }
  for (const name of ['position', 'normal', 'skinIndex', 'skinWeight']) {
    const all = small.map((g) => g.attributes[name]), list = new all[0].array.constructor(all.reduce((n, a) => n + a.array.length, 0));
    let k = 0; for (const a of all) { list.set(a.array, k); k += a.array.length; }
    out.setAttribute(name, new THREE.BufferAttribute(list, all[0].itemSize));
  }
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
  neck: (x, y) => (1 - 0.5 * step(-0.085, 0.01, y - BONES.head[2] - jaw(x)) * step(-0.03, 0.045, x)) * // the shadow of the jaw
    (1 - 0.35 * step(0.0, -0.03, y)),
  head: (x, y, z) => { const [rx, rz, cx] = headAt(y); return 1 - 0.4 * step(-0.01, 0.04, x) * step(1, 0.7, Math.hypot((x - cx) / rx, z / rz)) * step(-0.02, -0.04, y); }, // under the jaw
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
/** Everything from the waist up with face `i`; on a bald head there is less skull. */
export const upperWith = (i, bald = false) => (uppers[i + (bald ? HEADS.length : 0)] ||= skinned([...upper, ['face', head(HEADS[i], bald), 'head', all('head'), undefined, SHADE.head]], UPPER_SLOTS));
export const LOWER = skinned(lower, LOWER_SLOTS);
// From further away: a tenth of it, and without the smallest parts.
const smallest = (slots) => ['cuff', 'strap', 'sockTop', 'sole'].map((s) => slots.indexOf(s)).filter((i) => i >= 0), farUppers = [];
export const farUpper = (i, bald = false) => (farUppers[i + (bald ? HEADS.length : 0)] ||= simpler(upperWith(i, bald), 0.02, smallest(UPPER_SLOTS)));
let farLowerGeo, bodyCaster;
export const farLower = () => (farLowerGeo ||= simpler(LOWER, 0.024, smallest(LOWER_SLOTS)));
export const casterGeo = () => (bodyCaster ||= caster([upperWith(0), LOWER], 0.045));
