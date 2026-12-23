import * as THREE from 'three';

// The match ball: 12 panels with five sides and 20 with six, sewn together. Its
// pictures are worked out from where on the ball each spot is, so nothing is
// squeezed at the ends.
const COLOURS = ['#e8322b', '#1d3fbf', '#f2c230'], WHITE = '#f4f4f0';
const G = (1 + Math.sqrt(5)) / 2, L = Math.hypot(1, G), five = [], six = [];
for (const a of [-1, 1]) for (const b of [-G, G]) five.push([0, a / L, b / L], [a / L, b / L, 0], [b / L, 0, a / L]);
const near = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2] > 0.44; // two of them next to each other
for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) for (let k = j + 1; k < 12; k++) {
  if (!near(five[i], five[j]) || !near(five[j], five[k]) || !near(five[i], five[k])) continue;
  const m = [0, 1, 2].map((q) => five[i][q] + five[j][q] + five[k][q]), l = Math.hypot(...m);
  six.push(m.map((v) => v / l));
}
/** Their middles, and one over how far they are from the middle of the ball. */
const MIDDLES = new Float32Array([...five.map((p) => [...p, 1 / 2.32744]), ...six.map((p) => [...p, 1 / 2.26728])].flat());
const INKS = five.map((_, i) => COLOURS[i % 3]);

const at = { panel: 0, edge: 0 };
/** Which panel is in this direction (the first 12 have five sides), and how far it is from the seam. */
function panelAt(x, y, z) {
  let one = 0, two = 0, best = 0;
  for (let i = 0; i < 32; i++) {
    const v = (MIDDLES[i * 4] * x + MIDDLES[i * 4 + 1] * y + MIDDLES[i * 4 + 2] * z) * MIDDLES[i * 4 + 3];
    if (v > one) { two = one; one = v; best = i; } else if (v > two) two = v;
  }
  at.panel = best; at.edge = (one - two) * 2.3;
  return at;
}
/** For every spot of a picture that is w by h, as it goes round a ball in Three.js. */
function around(w, h, each) {
  for (let j = 0, i = 0; j < h; j++) {
    const t = (1 - (j + 0.5) / h) * Math.PI, s = Math.sin(t), y = Math.cos(t);
    for (let k = 0; k < w; k++, i++) { const p = ((k + 0.5) / w) * Math.PI * 2; each(i, panelAt(-Math.cos(p) * s, y, Math.sin(p) * s), s); }
  }
}
function picture(data, w, h) {
  const t = new THREE.DataTexture(data, w, h);
  t.wrapS = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; t.userData.shared = true;
  return t;
}

let made = null;
/** { map, normalMap } for both arenas. */
export function ballPictures() {
  if (made) return made;
  const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), white = rgb(WHITE), inks = INKS.map(rgb);
  const W = 1024, H = 512, data = new Uint8Array(W * H * 4);
  around(W, H, (i, { panel, edge }) => {
    // Colour in the panels with five sides, with a white rim, a dark seam, and a little shade next to it.
    const ink = panel < 12 && edge > 0.05 ? inks[panel] : white, seam = Math.min(1, Math.max(0, (0.016 - edge) / 0.008));
    const k = (1 - 0.62 * seam) * (1 - 0.1 * Math.max(0, 1 - edge / 0.07)) * (0.985 + Math.random() * 0.03);
    for (let c = 0; c < 3; c++) data[i * 4 + c] = Math.min(255, ink[c] * k);
    data[i * 4 + 3] = 255;
  });
  const map = picture(data, W, H);
  map.colorSpace = THREE.SRGBColorSpace;

  // Seams are sunk in, and the skin has a fine grain.
  const w = 512, h = 256, high = new Float32Array(w * h), thin = new Float32Array(w * h), slopes = new Uint8Array(w * h * 4);
  around(w, h, (i, { edge }, s) => { high[i] = Math.min(1, edge / 0.03) ** 0.6 + (Math.random() - 0.5) * 0.05; thin[i] = Math.max(0.15, s); });
  for (let j = 0; j < h; j++) for (let k = 0; k < w; k++) {
    const i = j * w + k, get = (x, y) => high[Math.max(0, Math.min(h - 1, y)) * w + ((x + w) % w)];
    const nx = (get(k - 1, j) - get(k + 1, j)) * 0.5 / thin[i], ny = (get(k, j - 1) - get(k, j + 1)) * 0.5, l = Math.hypot(nx, ny, 1);
    slopes[i * 4] = 128 + 127 * nx / l; slopes[i * 4 + 1] = 128 + 127 * ny / l; slopes[i * 4 + 2] = 128 + 127 / l; slopes[i * 4 + 3] = 255;
  }
  return made = { map, normalMap: picture(slopes, w, h) };
}

/** The same ball in flat pieces of one colour each. */
export function plainBall(r) {
  const g = new THREE.IcosahedronGeometry(r, 3), { position: p } = g.attributes, rgb = new Float32Array(p.count * 3), c = new THREE.Color();
  for (let i = 0; i < p.count; i += 3) {
    const m = [0, 1, 2].map((q) => p.array[i * 3 + q] + p.array[i * 3 + 3 + q] + p.array[i * 3 + 6 + q]), l = Math.hypot(...m);
    const on = five.findIndex((f) => (f[0] * m[0] + f[1] * m[1] + f[2] * m[2]) / l > 0.965);
    c.set(on < 0 ? '#ffffff' : INKS[on]);
    for (let q = 0; q < 3; q++) c.toArray(rgb, (i + q) * 3);
  }
  return g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
}
