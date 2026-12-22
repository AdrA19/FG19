// Hands: bones with flesh around them that melts together where they meet, so
// there are no seams. A shape is a function giving the distance to it; its
// surface is found on a fine grid.
import * as THREE from 'three';

/** Flesh along a line, from radius `a` to radius `b`. */
export const bone = (from, to, a, b = a) => ({ from, d: to.clone().sub(from), l: to.distanceToSquared(from), a, b });
export function near(p, { from, d, l, a, b }) {
  const x = p.x - from.x, y = p.y - from.y, z = p.z - from.z, t = Math.max(0, Math.min(1, (x * d.x + y * d.y + z * d.z) / l));
  return Math.hypot(x - d.x * t, y - d.y * t, z - d.z * t) - a - (b - a) * t;
}
/** The nearer of two, blended over about `k` metres. */
export const melt = (a, b, k) => { const h = Math.max(0, k - Math.abs(a - b)) / k; return Math.min(a, b) - h * h * k * 0.25; };

/** Triangles round everything where `field` is below 0, on a grid of `size` metres (surface nets). */
export function skinOver(field, box, size) {
  const B = 8, pos = [], idx = [], vert = new Map(), val = new Map(), p = new THREE.Vector3();
  const n = ['x', 'y', 'z'].map((k) => Math.ceil((box.max[k] - box.min[k]) / size / B) * B + 1), key = (x, y, z) => (z * n[1] + y) * n[0] + x;
  const at = (x, y, z) => {
    const k = key(x, y, z);
    let v = val.get(k);
    if (v === undefined) { v = field(p.set(x, y, z).multiplyScalar(size).add(box.min)); val.set(k, v); }
    return v;
  };
  const cells = [], half = B * size * 0.9 + size; // only where the surface can be
  for (let z = 0; z < n[2] - 1; z += B) for (let y = 0; y < n[1] - 1; y += B) for (let x = 0; x < n[0] - 1; x += B) {
    if (Math.abs(field(p.set(x + B / 2, y + B / 2, z + B / 2).multiplyScalar(size).add(box.min))) > half) continue;
    for (let c = 0; c < B * B * B; c++) cells.push([x + c % B, y + ((c / B) | 0) % B, z + ((c / B / B) | 0)]);
  }
  for (const [x, y, z] of cells) { // a point in every cell that the surface goes through
    const c = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => at(x + (i & 1), y + ((i >> 1) & 1), z + (i >> 2)));
    if (c.every((v) => v < 0) || c.every((v) => v >= 0)) continue;
    let k = 0, X = 0, Y = 0, Z = 0;
    for (let a = 0; a < 8; a++) for (const bit of [1, 2, 4]) {
      if (a & bit || (c[a] < 0) === (c[a | bit] < 0)) continue;
      const t = c[a] / (c[a] - c[a | bit]);
      X += (a & 1) + (bit === 1 ? t : 0); Y += ((a >> 1) & 1) + (bit === 2 ? t : 0); Z += (a >> 2) + (bit === 4 ? t : 0); k++;
    }
    vert.set(key(x, y, z), pos.length / 3);
    pos.push(box.min.x + (x + X / k) * size, box.min.y + (y + Y / k) * size, box.min.z + (z + Z / k) * size);
  }
  for (const [x, y, z] of cells) { // and a square round every edge it cuts
    const inside = at(x, y, z) < 0;
    for (const [dx, dy, dz, u, v] of [[1, 0, 0, [0, 1, 0], [0, 0, 1]], [0, 1, 0, [0, 0, 1], [1, 0, 0]], [0, 0, 1, [1, 0, 0], [0, 1, 0]]]) {
      if (inside === at(x + dx, y + dy, z + dz) < 0) continue;
      const q = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([i, j]) => vert.get(key(x - u[0] * i - v[0] * j, y - u[1] * i - v[1] * j, z - u[2] * i - v[2] * j)));
      if (q.includes(undefined)) continue;
      const [a, b, c, d] = inside ? q : q.reverse();
      idx.push(a, b, c, a, c, d);
    }
  }
  return { pos, idx };
}
