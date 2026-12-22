// Your own hands on the ball, seen through your eyes: for throw-ins.
import * as THREE from 'three';
import { BALL_R } from '../sim/constants.js';

/** A point near the ball's skin: `turn` round from the side facing you, `up` from its middle. */
function on(turn, up, off = 0.012) {
  const r = BALL_R + off;
  return new THREE.Vector3(Math.sin(turn) * Math.cos(up) * r, Math.sin(up) * r, Math.cos(turn) * Math.cos(up) * r);
}

// ---------------------------------------------------------------- one arm
// Bones with flesh around them that melts together where they meet, so there
// are no seams: the distance to that shape is worked out on a fine grid and
// its surface turned into triangles. This is the right arm; the left is its mirror image.
/** Flesh along a line, from radius `a` to radius `b`. */
const bone = (from, to, a, b = a) => ({ from, d: to.clone().sub(from), l: to.distanceToSquared(from), a, b });
function near(p, { from, d, l, a, b }) {
  const x = p.x - from.x, y = p.y - from.y, z = p.z - from.z, t = Math.max(0, Math.min(1, (x * d.x + y * d.y + z * d.z) / l));
  return Math.hypot(x - d.x * t, y - d.y * t, z - d.z * t) - a - (b - a) * t;
}
/** The nearer of two, blended over about `k` metres. */
const melt = (a, b, k) => { const h = Math.max(0, k - Math.abs(a - b)) / k; return Math.min(a, b) - h * h * k * 0.25; };

const WRIST = on(0.98, -0.93, 0.034), ELBOW = new THREE.Vector3(0.33, -0.64, 0.32);
/** Knuckle, two joints and tip of each finger, first finger first: [turn, up] on the ball; then how thick it is. */
const FINGERS = [
  [[0.72, -0.16], [0.68, 0.1], [0.65, 0.27], [0.63, 0.41], 0.0128], [[0.92, -0.1], [0.9, 0.19], [0.89, 0.38], [0.88, 0.53], 0.0132],
  [[1.12, -0.13], [1.13, 0.13], [1.15, 0.31], [1.16, 0.45], 0.0126], [[1.31, -0.23], [1.36, -0.03], [1.4, 0.1], [1.43, 0.22], 0.0112],
];
const THUMB = [[0.86, -0.74], [0.6, -0.5], [0.42, -0.28], [0.32, -0.1]];
const digits = [], palm = [], nails = [], creases = [];
for (const [k, p, m, t, w] of FINGERS) {
  const at = [on(...k, 0.015), on(...p, 0.0125), on(...m, 0.011), on(...t, 0.0095)];
  digits.push([bone(at[0], at[1], w * 1.08, w), bone(at[1], at[2], w, w * 0.92), bone(at[2], at[3], w * 0.92, w * 0.78)]);
  palm.push(bone(WRIST.clone().lerp(at[0], 0.16), at[0], 0.02, 0.0148));
  nails.push([on(...t, 0.0095 + w * 0.72).lerp(on(...m, 0.0095 + w * 0.8), 0.06), w * 0.72]); creases.push(on(...p, 0.0125 + w), on(...m, 0.011 + w * 0.9));
}
{
  const at = [on(...THUMB[0], 0.022), on(...THUMB[1], 0.017), on(...THUMB[2], 0.0145), on(...THUMB[3], 0.012)];
  digits.push([bone(at[1], at[2], 0.0168, 0.015), bone(at[2], at[3], 0.015, 0.0122)]);
  palm.push(bone(at[0], at[1], 0.026, 0.0185)); // the ball of the thumb
  nails.push([on(...THUMB[3], 0.0225), 0.0098]); creases.push(on(...THUMB[2], 0.027));
}
// The forearm: narrow above the wrist, thickest below the elbow.
const along = (t) => WRIST.clone().lerp(ELBOW, t);
const ARM = [bone(on(0.98, -0.7, 0.022), WRIST, 0.024, 0.0265), bone(WRIST, along(0.2), 0.0265, 0.028), bone(along(0.2), along(0.42), 0.028, 0.034), bone(along(0.42), along(0.66), 0.034, 0.042), bone(along(0.66), along(1), 0.042, 0.044)];

function flesh(p) {
  let hand = 1, d = 1, limb = 1;
  for (const b of palm) hand = melt(hand, near(p, b), 0.018);
  for (const b of ARM) limb = Math.min(limb, near(p, b));
  hand = melt(hand, limb, 0.02);
  digits.forEach((bones, i) => {
    let f = 1;
    for (const b of bones) f = Math.min(f, near(p, b)); // the ends match, so nothing to blend
    d = Math.min(d, melt(f, hand, i === 4 ? 0.022 : 0.011)); // thumb: with the web of skin beside it
  });
  return d;
}

/** Triangles round everything where `field` is below 0, on a grid of `size` metres (surface nets). */
function skinOver(field, box, size) {
  const B = 8, pos = [], idx = [], vert = new Map(), val = new Map(), p = new THREE.Vector3();
  const n = ['x', 'y', 'z'].map((k) => Math.ceil((box.max[k] - box.min[k]) / size) + 1), key = (x, y, z) => (z * n[1] + y) * n[0] + x;
  const at = (x, y, z) => {
    const k = key(x, y, z);
    let v = val.get(k);
    if (v === undefined) { v = field(p.set(x, y, z).multiplyScalar(size).add(box.min)); val.set(k, v); }
    return v;
  };
  const cells = [], half = B * size * 0.9 + size; // only where the surface can be
  for (let z = 0; z < n[2]; z += B) for (let y = 0; y < n[1]; y += B) for (let x = 0; x < n[0]; x += B) {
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

let arm = null;
function armGeometry() {
  if (arm) return arm;
  const box = new THREE.Box3().setFromPoints([...palm, ...ARM, ...digits.flat()].flatMap((b) => [b.from, b.from.clone().add(b.d)])).expandByScalar(0.055);
  const { pos, idx } = skinOver(flesh, box, 0.0045), p = new THREE.Vector3(), v = new THREE.Vector3(), col = [];
  arm = new THREE.BufferGeometry();
  arm.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  arm.setIndex(idx);
  arm.computeVertexNormals();
  for (let i = 0; i < pos.length; i += 3) {
    const [x, y, z] = [pos[i], pos[i + 1], pos[i + 2]];
    v.fromBufferAttribute(arm.attributes.normal, i / 3);
    // Darker in the folds and next to the ball, warmer at the joints, and paler nails.
    p.set(x, y, z);
    const fold = 1 - 0.18 * Math.min(1, Math.max(0, (0.005 - flesh(p.addScaledVector(v, 0.007))) / 0.004)), touch = 1 - 0.35 * Math.max(0, 1 - Math.max(0, Math.hypot(x, y, z) - BALL_R) / 0.022);
    p.set(x, y, z);
    const joint = Math.max(...creases.map((c) => Math.exp(-c.distanceToSquared(p) / 5e-5))), nail = nails.some(([c, r]) => c.distanceTo(p) < r);
    const k = fold * touch;
    if (nail) col.push(1.3 * k, 1.24 * k, 1.24 * k); else col.push(k * (1 - 0.05 * joint), k * (1 - 0.2 * joint), k * (1 - 0.22 * joint));
  }
  arm.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return arm;
}

export class Hands {
  constructor() {
    this.skin = new THREE.MeshStandardMaterial({ roughness: 0.62 });
    this.flesh = new THREE.MeshStandardMaterial({ roughness: 0.6, vertexColors: true });
    this.root = new THREE.Group();
    this.hold = new THREE.Group(); // turns forward from the shoulders
    this.root.add(this.hold);
    this.ball = new THREE.Mesh();
    const grip = this.grip = new THREE.Group();
    grip.position.set(0, 0.22, -0.52);
    grip.add(this.ball);
    this.hold.add(grip);
    const round = this.round = new THREE.Group(), boxes = this.boxes = new THREE.Group(); // boxes: for the ultra low graphics
    grip.add(round, boxes);
    const add = (geo, to) => { const m = new THREE.Mesh(geo, this.skin); m.frustumCulled = false; to.add(m); return m; };
    for (const s of [-1, 1]) {
      add(new THREE.BoxGeometry(0.06, 0.2, 0.15), boxes).position.set(s * (BALL_R + 0.03), -0.02, 0.02);
      const block = add(new THREE.BoxGeometry(0.085, 0.62, 0.085), boxes);
      block.position.set(s * (BALL_R + 0.09), -0.4, 0.14); block.rotation.set(-0.45, 0, s * 0.2);
    }
    setTimeout(() => this.build(), 1500); // it takes a moment, so not while the game is starting
    this.root.visible = false;
    this.thrown = 9; // seconds since the ball left them
  }

  build() {
    if (this.round.children.length) return;
    for (const side of [-1, 1]) {
      const m = new THREE.Mesh(armGeometry(), this.flesh);
      m.scale.x = side; m.frustumCulled = false;
      this.round.add(m);
    }
  }

  /** holding: the ball is in them right now. */
  update(ballMesh, blocky, camera, holding, skin, dt) {
    if (this.root.parent !== ballMesh.parent) ballMesh.parent.add(this.root); // each arena is a scene of its own
    this.ball.geometry = ballMesh.geometry; this.ball.material = ballMesh.material;
    this.round.visible = !blocky; this.boxes.visible = blocky;
    this.thrown = holding ? 0 : this.thrown + dt;
    const t = Math.min(1, this.thrown / 0.28);
    this.root.visible = t < 1;
    if (!this.root.visible) return;
    if (!blocky) this.build();
    this.skin.color.set(skin); this.flesh.color.set(skin);
    this.ball.visible = holding;
    this.root.position.copy(camera.position); this.root.quaternion.copy(camera.quaternion);
    this.hold.rotation.x = -t * 1.1; // arms follow the ball forward and down
    this.hold.position.z = -t * 0.12;
  }
  hide() { this.root.visible = false; this.thrown = 9; }
}
