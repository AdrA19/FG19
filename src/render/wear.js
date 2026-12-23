import * as THREE from 'three';
import { HALF_L, HALF_W, ARENA } from '../sim/constants.js';
import { AIR } from './air.js';
import { cloudy, numbers } from './grain.js';

// What a match leaves behind: trodden grass, marks where people slid, and mud on
// their clothes. It only looks at the players. One match at a time, for all kinds
// of graphics, so changing those does not clean the pitch.
const COLS = HALF_L * 2 + 20, ROWS = HALF_W * 2 + 16; // the grass of the full pitch (world.js), a square metre each
const feet = new Float32Array(COLS * ROWS), trodden = new Uint8Array(COLS * ROWS);
let map = null, since = 0;

/** Where the grass is worn, as a picture that goes over the whole of it. */
export function footfall() {
  if (map) return map;
  map = new THREE.DataTexture(trodden, COLS, ROWS, THREE.RedFormat);
  map.magFilter = map.minFilter = THREE.LinearFilter; map.needsUpdate = true;
  return map;
}
const tread = (x, z, much) => {
  const i = Math.floor(x + COLS / 2), j = Math.floor(ROWS / 2 - z); // its first row is at the far end
  if (i >= 0 && j >= 0 && i < COLS && j < ROWS) feet[j * COLS + i] = Math.min(0.9, feet[j * COLS + i] + much);
};

// ---------------------------------------------------------------- slides
const MOST = 160, marks = [], beds = new Set();
const MUD = ['#5a4630', '#4f4029', '#665035', '#57492c'];
let next = 0, seen = null, where = null; // the match, and the arena it is in
const o = new THREE.Object3D(), c = new THREE.Color();
function lay(bed, i) {
  const { x, z, tx, tz, wide, tone } = marks[i], long = Math.hypot(tx - x, tz - z);
  o.position.set((x + tx) / 2, bed.userData.high, (z + tz) / 2); o.rotation.y = -Math.atan2(tz - z, tx - x);
  o.scale.set(long + wide, 1, wide); o.updateMatrix();
  bed.setMatrixAt(i, o.matrix); bed.setColorAt(i, tone);
  bed.count = marks.length; bed.instanceMatrix.needsUpdate = bed.instanceColor.needsUpdate = true;
}
/** Put the marks into a scene. kind: 'grass', 'court' (only scuffs), or 'blocks' and 'round' without a picture. */
export function marksIn(scene, kind) {
  const plain = kind === 'blocks' || kind === 'round', rough = cloudy(9), fine = cloudy(23);
  const alphaMap = plain ? null : numbers(64, (u, v) => { // streaks along it, thin at the edges
    const a = Math.min(1, 2.6 * Math.min(u * 1.6, (1 - u) * 1.6, v, 1 - v)) * (0.35 + 0.9 * fine(u * 0.13, v) - 0.35 * rough(u, v));
    return [a, a, a, 1];
  });
  const mat = new THREE.MeshLambertMaterial({ alphaMap, transparent: true, opacity: ARENA === 'cage' ? 0.2 : plain ? 0.5 : 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  const bed = new THREE.InstancedMesh((kind === 'round' ? new THREE.CircleGeometry(0.5, 12) : new THREE.PlaneGeometry(1, 1)).rotateX(-Math.PI / 2), mat, MOST);
  bed.setColorAt(0, c.set('#ffffff')); // so that it has colours from the start
  bed.userData = { high: plain ? 0.012 : 0.006, arena: ARENA };
  bed.count = 0; bed.frustumCulled = false; bed.receiveShadow = true; bed.renderOrder = -2; // under everything else that is see-through
  scene.add(bed); beds.add(bed);
  if (bed.userData.arena === where) marks.forEach((_, i) => lay(bed, i));
}

// ---------------------------------------------------------------- clothes
const stains = new WeakMap();
/** How dirty somebody is, from 0 to 1, as { value }: a shader can hold on to it. */
export function dirtOf(p) {
  let d = stains.get(p);
  if (!d) stains.set(p, d = { value: 0, who: p.name });
  if (d.who !== p.name) { d.who = p.name; d.value = 0; } // someone else has come on, in clean clothes
  return d;
}

// ---------------------------------------------------------------- a match
const doing = new WeakMap();
/** Look at a match, once a frame, when everybody is where they really are. */
export function wearDown(match, dt) {
  if (match !== seen) {
    seen = match; where = ARENA;
    feet.fill(0); trodden.fill(0); since = 0; marks.length = next = 0;
    if (map) map.needsUpdate = true;
    for (const bed of beds) bed.count = 0;
  }
  if (!match || dt <= 0) return;
  // So much for every metre that anybody runs that the end of a match looks the same, however long it is.
  const grass = ARENA !== 'cage', much = (10.8 / match.opts.halfSeconds) * (1 + AIR.wet.value), mud = 1 - AIR.snow.value;
  for (const p of match.players) {
    let is = doing.get(p);
    if (!is) doing.set(p, is = { mark: null, slid: false, fell: false });
    const { x, y, z } = p.pos, speed = Math.hypot(p.vel.x, p.vel.z), down = p.slide > 0 || p.dive > 0, fell = p.trip > 0;
    if (grass) {
      const more = (down && !is.slid ? (p.slide > 0 ? 0.25 : 0.12) : 0) + (fell && !is.fell ? 0.15 : 0);
      if (more) { const dirt = dirtOf(p); dirt.value = Math.min(1, dirt.value + more * mud); }
      if (y < 0.05) tread(x, z, speed * dt * much);
    }
    is.slid = down; is.fell = fell;
    if (!down) { is.mark = null; continue; }
    if (y > 0.15 || speed < 0.8) continue;
    let m = is.mark;
    if (m && marks[m.at] === m && Math.hypot(x - m.tx, z - m.tz) < 2) { m.tx = x; m.tz = z; }
    else { // a new one, in the place of the oldest if there are too many
      const tone = new THREE.Color(!grass ? '#1c1c1e' : mud < 0.7 ? '#4a7a3c' : MUD[Math.floor(Math.random() * MUD.length)]);
      m = is.mark = { at: next, x, z, tx: x, tz: z, wide: 0.5 + Math.random() * 0.2, tone: tone.multiplyScalar(1 - 0.4 * AIR.wet.value) };
      marks[next] = m; next = (next + 1) % MOST;
    }
    for (const bed of beds) if (bed.userData.arena === ARENA) lay(bed, m.at);
  }
  if (!grass || (since += dt) < 2) return;
  since = 0;
  for (let i = 0; i < feet.length; i++) trodden[i] = feet[i] * 255;
  if (map) map.needsUpdate = true;
}
