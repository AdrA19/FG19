import * as THREE from 'three';

// Shared body-part geometry. Everything is lofted: a stack of elliptical
// cross-sections, so limbs get real muscle shapes instead of tubes.
// Axes: +x front, +y up, z sideways. u = 0.25 faces front, 0.75 the back.

/** sections: top to bottom, [y, radius front-back, radius sideways, x offset]. */
function loft(sections, seg = 16, steps = 3) {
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
  });
}

/** Closed-around surface from point(row, u) => [x, y, z, v]. */
function grid(rows, seg, point) {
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
  g.computeVertexNormals();
  // Close the shading seam where u wraps round.
  const n = g.attributes.normal;
  for (let r = 0; r < rows; r++) {
    const a = r * w, b = a + seg;
    const v = new THREE.Vector3(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize();
    n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z);
  }
  return g;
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
  [0.015, 0.11, 0.087, -0.006], [-0.025, 0.101, 0.082, 0], [-0.06, 0.087, 0.072, 0.008], [-0.09, 0.068, 0.056, 0.019],
  [-0.112, 0.044, 0.037, 0.03], [-0.122, 0.004, 0.004, 0.033],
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
  const rows = 12, seg = 32;
  const noise = (a, r) => Math.sin(a * 9 + r * 2.1) * Math.sin(a * 5 - r * 3.3) + Math.sin(a * 17 + r * 5) * 0.5;
  return grid(rows, seg, (r, u) => {
    const a = u * Math.PI * 2;
    const f = Math.sin(a); // 1 front, 0 sides, -1 back
    const line = f > 0 ? side + (front - side) * Math.min(1, f * 1.7) ** 1.5 : side + (back - side) * Math.min(1, -f * 1.6);
    const t = r / (rows - 1);
    const y = HEAD_TOP - (HEAD_TOP - line) * t ** 1.4;
    const [rx, rz, cx] = headAt(y);
    const up = Math.max(0, Math.min(1, (y - 0.03) / 0.08));
    let k = (sides + (thick - sides) * up) * (r === rows - 1 ? 0.1 : 1);
    k += rough * noise(a, r) * (r === 0 || r === rows - 1 ? 0 : 1) * (0.3 + 0.7 * up);
    const open = r === 0 ? 0 : Math.min(1, 0.55 + r * 0.25); // close and round off the crown
    return [cx + Math.sin(a) * (rx + k * open), y + k * up, Math.cos(a) * (rz + k * open), 1 - t];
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

export const GEO = {
  torso: loft([
    [0.625, 0.058, 0.068, -0.008], [0.6, 0.074, 0.092, -0.01], [0.585, 0.09, 0.15, -0.01], [0.555, 0.104, 0.208, -0.006], [0.48, 0.121, 0.222, 0],
    [0.4, 0.126, 0.208, 0.004], [0.28, 0.115, 0.183, 0.002], [0.16, 0.108, 0.168, 0], [0.05, 0.124, 0.183, 0], [-0.06, 0.145, 0.208, 0], [-0.105, 0.149, 0.214, 0],
  ], 28),
  collar: loft([[0.642, 0.058, 0.066, -0.008], [0.625, 0.066, 0.076, -0.009], [0.605, 0.077, 0.096, -0.01]], 20, 2),
  sleeve: loft([[0.036, 0.004, 0.004], [0.028, 0.034, 0.03], [0.002, 0.058, 0.05], [-0.05, 0.066, 0.059], [-0.12, 0.065, 0.059], [-0.2, 0.071, 0.065]], 16),
  cuff: loft([[-0.182, 0.0712, 0.0652], [-0.203, 0.0725, 0.0665]], 16, 1),
  upperArm: loft([[-0.02, 0.045, 0.042], [-0.12, 0.05, 0.045], [-0.19, 0.051, 0.044, 0.004], [-0.26, 0.042, 0.038], [-0.31, 0.037, 0.036, -0.003], [-0.335, 0.02, 0.02]], 12),
  foreArm: loft([[0.03, 0.02, 0.02], [0.01, 0.036, 0.035], [-0.05, 0.044, 0.041, 0.003], [-0.1, 0.042, 0.037, 0.003], [-0.18, 0.031, 0.026], [-0.235, 0.025, 0.02], [-0.26, 0.022, 0.017]], 12),
  hand: hand(),
  pelvis: loft([[0.06, 0.09, 0.14], [0, 0.108, 0.165], [-0.08, 0.116, 0.17], [-0.14, 0.08, 0.13], [-0.165, 0.004, 0.02]], 20),
  shortLeg: loft([[0.05, 0.06, 0.06], [0, 0.094, 0.088], [-0.1, 0.114, 0.104], [-0.2, 0.124, 0.113], [-0.285, 0.129, 0.117]], 18),
  thigh: loft([[-0.05, 0.085, 0.08], [-0.15, 0.091, 0.082, 0.005], [-0.25, 0.082, 0.073, 0.006], [-0.35, 0.064, 0.059, 0.002], [-0.41, 0.057, 0.054, 0.004], [-0.45, 0.057, 0.053, 0.006], [-0.49, 0.048, 0.046], [-0.515, 0.015, 0.015]], 16),
  shin: loft([[-0.02, 0.05, 0.047], [-0.07, 0.057, 0.052, -0.004], [-0.13, 0.063, 0.056, -0.012], [-0.2, 0.056, 0.05, -0.01], [-0.29, 0.042, 0.039, -0.004], [-0.36, 0.036, 0.034], [-0.42, 0.04, 0.034, 0.002], [-0.44, 0.02, 0.02]], 14),
  sockTop: loft([[-0.016, 0.052, 0.049], [-0.06, 0.0585, 0.0535, -0.003]], 14, 2),
  boot: boot(),
  sole: sole(),
  neck: loft([[0.12, 0.048, 0.046, 0.004], [0.05, 0.05, 0.05], [-0.01, 0.056, 0.062, -0.004], [-0.06, 0.07, 0.1, -0.008]], 14),
  head: loft(HEAD, 32),
  nose: loft([[0.03, 0.004, 0.006, -0.006], [0.01, 0.011, 0.0095, 0], [-0.012, 0.018, 0.0135, 0.004], [-0.022, 0.015, 0.0155, 0.002], [-0.029, 0.003, 0.005, -0.002]], 10),
  ear: (() => { const g = new THREE.SphereGeometry(0.026, 10, 8); g.scale(0.75, 1.15, 0.35); return g; })(),
  bun: new THREE.SphereGeometry(0.042, 12, 10),
};
