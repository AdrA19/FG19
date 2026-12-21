import * as THREE from 'three';

// Shared body-part geometry. Everything is lofted: a stack of elliptical
// cross-sections, so limbs get real muscle shapes instead of tubes.
// Axes: +x front, +y up, z sideways. u = 0.25 faces front, 0.75 the back.

/** sections: top to bottom, [y, radius front-back, radius sideways, x offset]. */
function loft(sections, seg = 16, steps = 3, bumps = null) {
  // Catmull-Rom between sections keeps the silhouette smooth.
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
  const top = rows[0][0], h = top - rows[rows.length - 1][0];
  return grid(rows.length, seg, (r, u) => {
    const [y, rx, rz, cx] = rows[r];
    const a = u * Math.PI * 2;
    return [cx + Math.sin(a) * rx, y, Math.cos(a) * rz, 1 - (top - y) / h];
  }, bumps);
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

// ---------------------------------------------------------------- head
const HEAD = [
  [0.13, 0.004, 0.004, -0.012], [0.122, 0.05, 0.043, -0.012], [0.098, 0.086, 0.071, -0.012], [0.058, 0.106, 0.085, -0.01],
  [0.015, 0.11, 0.087, -0.006], [-0.025, 0.101, 0.082, 0], [-0.06, 0.088, 0.0755, 0.007], [-0.09, 0.072, 0.063, 0.016],
  [-0.112, 0.049, 0.045, 0.027], [-0.122, 0.004, 0.004, 0.032],
];
export const HEAD_TOP = 0.13, HEAD_BOTTOM = -0.122;

function headAt(y) {
  for (let i = 0; i < HEAD.length - 1; i++) {
    const a = HEAD[i], b = HEAD[i + 1];
    if (y <= a[0] && y >= b[0]) {
      const t = (a[0] - y) / (a[0] - b[0]);
      return [1, 2, 3].map((c) => a[c] + (b[c] - a[c]) * t);
    }
  }
  return [0.004, 0.004, 0];
}

/** Hair: a shell over the skull that stops at a hairline per direction. */
function hair({ front = 0.075, side = 0.0, back = -0.06, thick = 0.012, sides = thick, rough = 0 }) {
  const rows = 22, seg = 48;
  const noise = (a, r) => Math.sin(a * 9 + r * 1.1) * Math.sin(a * 5 - r * 1.7) + Math.sin(a * 17 + r * 2.6) * 0.5;
  return grid(rows, seg, (r, u) => {
    const a = u * Math.PI * 2;
    const f = Math.sin(a); // 1 front, 0 sides, -1 back
    const line = f > 0 ? side + (front - side) * Math.min(1, f * 1.7) ** 1.5 : side + (back - side) * Math.min(1, -f * 1.6);
    const t = r / (rows - 1);
    const y = HEAD_TOP - (HEAD_TOP - line) * t ** 1.9;
    const [rx, rz, cx] = headAt(y);
    // Grow straight out of the skull, so thick hair stays round.
    const up = Math.max(0, Math.min(1, y / HEAD_TOP)) ** 1.6, out = Math.sqrt(1 - up * up);
    let k = sides + (thick - sides) * Math.max(0, Math.min(1, (y - 0.02) / 0.07));
    k += rough * noise(a, r) * Math.min(1, r / 4) * (0.3 + 0.7 * up);
    k = Math.max(0.001, k * Math.min(1, (1 - t) * 4 + 0.12)); // thin out at the hairline
    return [cx + Math.sin(a) * (rx + k * out), y + k * up, Math.cos(a) * (rz + k * out), 1 - t];
  });
}

export const HAIR = [
  { geo: hair({ thick: 0.008 }) }, // crop
  { geo: hair({ thick: 0.024, sides: 0.006, rough: 0.005, front: 0.082 }) }, // textured top, faded sides
  { geo: hair({ thick: 0.05, sides: 0.042, rough: 0.004, front: 0.078, back: -0.07 }) }, // afro
  { geo: hair({ thick: 0.016, sides: 0.012, back: -0.09, side: -0.02 }), bun: true }, // tied back
  { geo: hair({ thick: 0.034, sides: 0.014, rough: 0.008, side: -0.03, back: -0.11, front: 0.066 }) }, // long and loose
  { geo: hair({ thick: 0.003, sides: 0.002 }) }, // buzz cut
];

// ---------------------------------------------------------------- hands
function hand() {
  const parts = [];
  const palm = new THREE.SphereGeometry(0.04, 12, 8); palm.scale(0.85, 1.1, 0.5); palm.translate(0, -0.032, 0);
  parts.push(palm);
  for (let i = 0; i < 4; i++) {
    const f = new THREE.CapsuleGeometry(0.0088, 0.042, 3, 6);
    f.rotateZ(0.35); f.translate(0.014 + (i - 1.5) * 0.016, -0.085 + Math.abs(i - 1.3) * 0.004, 0);
    parts.push(f);
  }
  const th = new THREE.CapsuleGeometry(0.0098, 0.032, 3, 6);
  th.rotateZ(0.8); th.translate(0.042, -0.035, 0);
  parts.push(th);
  const g = merge(parts); g.scale(1.15, 1.12, 1.15);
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

const FACE = [
  [0.1, 0.016, 0.036, 0.017, -0.009], [0.1, 0.042, 0.03, 0.02, 0.005], [0.105, 0.03, 0, 0.012, 0.003], // sockets, brow
  [0.078, -0.018, 0.056, 0.022, 0.0045], [0.045, 0.035, 0.08, 0.026, -0.004], // cheekbones, temples
  [0.1, -0.066, 0.01, 0.016, 0.002], [0.094, -0.086, 0, 0.012, -0.0025], [0.088, -0.106, 0, 0.02, 0.005], // lips, chin
  [0.02, -0.068, 0.068, 0.028, 0.006], [0.085, -0.05, 0.05, 0.02, -0.003], // jaw, hollow cheeks
];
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

const PARTS = {
  torso: loft([
    [0.625, 0.058, 0.068, -0.008], [0.6, 0.074, 0.092, -0.01], [0.585, 0.09, 0.15, -0.01], [0.553, 0.102, 0.2, -0.006], [0.48, 0.12, 0.214, 0],
    [0.4, 0.125, 0.206, 0.004], [0.28, 0.117, 0.188, 0.002], [0.16, 0.113, 0.178, 0], [0.05, 0.124, 0.184, 0], [-0.06, 0.143, 0.206, 0], [-0.115, 0.149, 0.214, 0],
  ], 30, 3, CHEST),
  collar: loft([[0.634, 0.0575, 0.061, -0.007], [0.637, 0.061, 0.065, -0.007], [0.624, 0.065, 0.074, -0.008], [0.604, 0.0765, 0.095, -0.01]], 28, 3),
  sleeve: loft([[0.034, 0.004, 0.004], [0.031, 0.03, 0.028], [0.015, 0.056, 0.05], [-0.015, 0.064, 0.056], [-0.06, 0.067, 0.059], [-0.12, 0.068, 0.061], [-0.2, 0.074, 0.068]], 18, 3),
  cuff: loft([[-0.182, 0.0742, 0.0682], [-0.203, 0.0755, 0.0695]], 22, 1),
  arm: loft([
    [-0.02, 0.045, 0.042], [-0.12, 0.05, 0.045], [-0.19, 0.049, 0.043, 0.003], [-0.255, 0.041, 0.038], [-0.3, 0.038, 0.038], [-0.345, 0.043, 0.041, 0.002],
    [-0.4, 0.042, 0.037, 0.003], [-0.48, 0.031, 0.026], [-0.535, 0.025, 0.02], [-0.56, 0.021, 0.016],
  ], 14, 3, ARM),
  hand: hand(),
  pelvis: loft([[0.06, 0.09, 0.14], [0, 0.108, 0.165], [-0.08, 0.116, 0.17], [-0.14, 0.08, 0.13], [-0.165, 0.004, 0.02]], 20),
  shorts: loft([[0.07, 0.06, 0.062], [0.02, 0.096, 0.09], [-0.09, 0.116, 0.106], [-0.19, 0.125, 0.114], [-0.275, 0.13, 0.118]], 20, 3, [[-0.1, -0.02, 0, 0.09, 0.012], [0.12, -0.15, 0, 0.1, 0.004]]),
  leg: loft([
    [-0.05, 0.085, 0.08], [-0.15, 0.09, 0.082, 0.005], [-0.25, 0.081, 0.073, 0.006], [-0.35, 0.064, 0.059, 0.002], [-0.41, 0.056, 0.054, 0.003],
    [-0.45, 0.054, 0.052, 0.002], [-0.49, 0.05, 0.048, 0], [-0.53, 0.047, 0.044, -0.003],
  ], 18, 3, LEG),
  sock: loft([[-0.055, 0.057, 0.0525, -0.003], [-0.09, 0.059, 0.053, -0.006], [-0.14, 0.061, 0.055, -0.011], [-0.2, 0.055, 0.05, -0.01], [-0.29, 0.042, 0.039, -0.004], [-0.36, 0.036, 0.034], [-0.42, 0.04, 0.034, 0.002], [-0.445, 0.02, 0.02]], 16, 2, CALF),
  sockTop: loft([[-0.05, 0.056, 0.0515, -0.002], [-0.056, 0.0605, 0.056, -0.003], [-0.09, 0.0625, 0.0565, -0.006], [-0.096, 0.058, 0.052, -0.006]], 18, 2),
  boot: boot(),
  sole: sole(),
  neck: loft([[0.12, 0.048, 0.046, 0.004], [0.05, 0.05, 0.05], [-0.01, 0.053, 0.055, -0.004], [-0.06, 0.054, 0.058, -0.007]], 18, 3, [[0.035, 0.03, 0.03, 0.025, 0.004]]),
  head: loft(HEAD, 44, 4, FACE),
  nose: loft([[0.044, 0.003, 0.006, -0.008], [0.016, 0.0105, 0.0085, -0.001], [-0.008, 0.0175, 0.0125, 0.004], [-0.021, 0.015, 0.0165, 0.002], [-0.029, 0.003, 0.005, -0.002]], 14, 3),
  ear: (() => { const g = new THREE.SphereGeometry(0.026, 10, 8); g.scale(0.75, 1.15, 0.35); return g; })(),
};
export const BUN = new THREE.SphereGeometry(0.042, 12, 10);

// ---------------------------------------------------------------- skeleton
/** name: [parent, x, y, z] in the parent's space. Limb 0 is the left one. */
export const BONES = {
  hips: [null, 0, 0.95, 0], waist: ['hips', 0, 0.1, 0], chest: ['waist', 0, 0.17, 0], neck: ['chest', 0, 0.35, 0], head: ['neck', 0, 0.17, 0],
};
[-1, 1].forEach((side, i) => Object.assign(BONES, {
  [`arm${i}`]: ['chest', 0, 0.26, side * 0.19], [`elbow${i}`]: [`arm${i}`, 0, -0.3, 0], [`hand${i}`]: [`elbow${i}`, 0, -0.245, 0],
  [`leg${i}`]: ['hips', 0, -0.06, side * 0.092], [`knee${i}`]: [`leg${i}`, 0, -0.44, 0], [`foot${i}`]: [`knee${i}`, 0, -0.41, 0], [`toe${i}`]: [`foot${i}`, 0.1, -0.05, 0],
}));
const NAMES = Object.keys(BONES);
const at = (name) => { const [parent, x, y, z] = BONES[name]; const p = parent ? at(parent) : [0, 0, 0]; return [p[0] + x, p[1] + y, p[2] + z]; };
const step = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/**
 * One skinned geometry from many parts. Each part: [slot, geometry, bone whose
 * space it is modelled in, weights(x, y, z) => [[bone, weight], ...], offset].
 * Parts that share a slot share a material.
 */
export function skinned(parts, slots) {
  const pos = [], nor = [], uv = [], si = [], sw = [], idx = [];
  const out = new THREE.BufferGeometry();
  slots.forEach((slot, m) => {
    const start = idx.length;
    for (const [s, g, bone, weights, off = [0, 0, 0]] of parts) {
      if (s !== slot) continue;
      const base = pos.length / 3, [ox, oy, oz] = at(bone);
      const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
      for (let i = 0; i < P.count; i++) {
        const x = P.getX(i) + off[0], y = P.getY(i) + off[1], z = P.getZ(i) + off[2];
        pos.push(x + ox, y + oy, z + oz); nor.push(N.getX(i), N.getY(i), N.getZ(i)); uv.push(U.getX(i), U.getY(i));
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
  out.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  out.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  out.setIndex(idx);
  return out;
}

const all = (bone) => () => [[bone, 1]];
const blend = (a, b, t) => [[a, 1 - t], [b, t]];
const shirt = (x, y) => {
  const low = 1 - step(-0.03, 0.13, y), high = step(0.14, 0.34, y);
  return [['hips', low], ['chest', high], ['waist', Math.max(0, 1 - low - high)]];
};
const upper = [
  ['shirt', PARTS.torso, 'hips', shirt], ['trim', PARTS.collar, 'hips', all('chest')],
  ['skin', PARTS.neck, 'neck', (x, y) => blend('chest', 'neck', step(-0.05, 0.03, y))],
  ['face', PARTS.head, 'head', all('head')], ['skin', PARTS.nose, 'head', all('head'), [0.101, -0.012, 0]],
];
const lower = [['pelvis', PARTS.pelvis, 'hips', all('hips')]];
[-1, 1].forEach((side, i) => {
  upper.push(
    ['skin', PARTS.ear, 'head', all('head'), [-0.012, 0, side * 0.088]],
    ['sleeve', PARTS.sleeve, `arm${i}`, all(`arm${i}`)], ['cuff', PARTS.cuff, `arm${i}`, all(`arm${i}`)],
    ['arm', PARTS.arm, `arm${i}`, (x, y) => blend(`arm${i}`, `elbow${i}`, step(-0.25, -0.35, y))],
    ['hand', PARTS.hand, `hand${i}`, all(`hand${i}`)],
  );
  lower.push(
    ['shorts', PARTS.shorts, `leg${i}`, (x, y) => blend('hips', `leg${i}`, step(0.05, -0.12, y))],
    ['skin', PARTS.leg, `leg${i}`, (x, y) => blend(`leg${i}`, `knee${i}`, step(-0.385, -0.495, y))],
    ['socks', PARTS.sock, `knee${i}`, (x, y) => blend(`knee${i}`, `foot${i}`, step(-0.36, -0.43, y))],
    ['sockTop', PARTS.sockTop, `knee${i}`, all(`knee${i}`)],
    ['boots', PARTS.boot, `foot${i}`, (x) => blend(`foot${i}`, `toe${i}`, step(0.075, 0.125, x))],
    ['sole', PARTS.sole, `foot${i}`, (x) => blend(`foot${i}`, `toe${i}`, step(0.075, 0.125, x))],
  );
});
export const UPPER_SLOTS = ['shirt', 'sleeve', 'cuff', 'trim', 'arm', 'hand', 'skin', 'face'];
export const LOWER_SLOTS = ['shorts', 'pelvis', 'skin', 'socks', 'sockTop', 'boots', 'sole'];
export const UPPER = skinned(upper, UPPER_SLOTS);
export const LOWER = skinned(lower, LOWER_SLOTS);
