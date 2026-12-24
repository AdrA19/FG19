import * as THREE from 'three';
import { mainColour, secondColour } from '../sim/teams.js';
import {
  HALF_L, HALF_W, GOAL_W, GOAL_H, GOAL_DEPTH, POST_R, BOX_DEPTH, BOX_W, SIX_DEPTH, SIX_W,
  CIRCLE_R, PEN_SPOT, BOARD_X, BOARD_Z, BALL_R, CAGE_H, ARENA,
} from '../sim/constants.js';
import { ROOF, STREET, FACADES, TOWERS, HUT, TANK, FANS, PLANTERS, bulbs } from './rooftop.js';
import { skinned, caster } from './body.js';
import { plainBall } from './ball.js';
import { shadowArea } from './world.js';
import { airAt, setLight, through, tone } from './air.js';
import { contacts, darken, lowShade } from './light.js';
import { CROWD } from './crowd.js';

// The two simplest kinds of graphics: no textures, small shadows, and the venue
// in a few draw calls, one for each part of it that is in view. Ultra low is all coloured boxes; in low,
// whatever isn't flat is round: balls and tubes.
const SHAPES = { box: new THREE.BoxGeometry(1, 1, 1), ball: new THREE.OctahedronGeometry(0.5, 1), rod: new THREE.CylinderGeometry(0.5, 0.5, 1, 8) };
{ const { position, normal } = SHAPES.ball.attributes; for (let i = 0; i < position.count; i++) normal.setXYZ(i, position.getX(i) * 2, position.getY(i) * 2, position.getZ(i) * 2); } // smooth, for all its few faces

/** What a piece is, besides its shape: the ground, somebody in the crowd (home, away, or both at once in the cage), or a flag. */
const GROUND = -1, HOME = 1, AWAY = 2, BOTH = 3, FLAG = 4;
/** Fans jump and flags sway in the vertex shader, by the `mood` of each piece. */
function lively(shader) {
  Object.assign(shader.uniforms, { crowdTime: CROWD.time, homeUp: CROWD.home, awayUp: CROWD.away, anyUp: CROWD.any });
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute float mood; uniform float crowdTime, homeUp, awayUp, anyUp;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      if (mood > 0.5) {
        float own = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453); // the same for a head and its body
        if (mood > 3.5) transformed.x += sin(crowdTime * 2.5 + instanceMatrix[3].x) * 0.2 / max(abs(instanceMatrix[0].x), 0.1);
        else {
          float up = step(own * 0.99 + 0.01, mood < 1.5 ? homeUp : mood < 2.5 ? awayUp : anyUp);
          transformed.y += up * abs(sin(crowdTime * (6.0 + 2.5 * own) + own * 40.0)) * 0.45 / max(instanceMatrix[1].y, 0.1);
        }
      }`);
  darken(shader);
}
const NOISE = `float airDice(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float airNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(airDice(i), airDice(i + vec2(1.0, 0.0)), f.x), mix(airDice(i + vec2(0.0, 1.0)), airDice(i + vec2(1.0, 1.0)), f.x), f.y); }`;
/** Flat ground: squares (or soft patches) a bit lighter and darker, dry in front of the goals. grass: 0 for a court. */
function floorOf(round, grass) {
  const mat = new THREE.MeshLambertMaterial(), turf = { value: new THREE.Vector3(HALF_L, round ? 1 : 0, grass) };
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.turf = turf;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vPlace;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlace = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vPlace; uniform vec3 turf;\n${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 across = fwidth(vPlace);
        float clear1 = 1.0 - smoothstep(0.12, 0.4, max(across.x, across.y)); // not where a square is only a few pixels
        float patch1 = turf.y > 0.5 ? airNoise(vPlace * 0.9) * 0.6 + airNoise(vPlace * 0.23) * 0.4 : airDice(floor(vPlace * 2.0) + 200.0);
        diffuseColor.rgb *= 1.0 + (patch1 - 0.5) * (turf.y > 0.5 ? 0.22 : 0.11) * clear1;
        vec2 goal1 = vec2(abs(vPlace.x) - turf.x + 2.0, vPlace.y) / vec2(4.5, 5.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(3.2, 0.95, 1.1), 0.5 * turf.z * exp(-dot(goal1, goal1)) * (0.4 + patch1));`);
  };
  return mat;
}

/** Collects boxes (and balls and tubes, when round), then draws them all at once. */
class Blocks {
  list = [];
  constructor(round) { this.round = round; }
  /** Centre, size, colour, turn about y. */
  add(x, y, z, w, h, d, color, yaw = 0, shape = 'box') { this.list.push([x, y, z, w, h, d, color, yaw, this.round ? shape : 'box', 0]); }
  /** What the last `n` pieces are, see above. */
  are(mood, n = 1) { for (const it of this.list.slice(-n)) it[9] = mood; }
  /** Round if it can be: a ball, or a tube standing up or along its longest side. */
  ball(x, y, z, w, h, d, color) { this.add(x, y, z, w, h, d, color, 0, 'ball'); }
  rod(x, y, z, w, h, d, color, up = false) { this.add(x, y, z, w, h, d, color, 0, up || h >= Math.max(w, d) ? 'up' : w > d ? 'x' : 'z'); }
  mesh() {
    const all = new THREE.Group(), o = new THREE.Object3D(), c = new THREE.Color();
    // The pitch is always drawn; what stands around it in squares of 30 m, so that those out of sight can be left out.
    const areas = new Map(), mat = new THREE.MeshLambertMaterial(), floor = this.list.some((it) => it[9] === GROUND) && floorOf(this.round, ARENA === 'cage' ? 0 : 1);
    mat.onBeforeCompile = lively;
    for (const it of this.list) {
      const [x,, z, w,, d,,, s, mood] = it, near = Math.max(w, d) > 45 || (Math.abs(x) < BOARD_X + 1 && Math.abs(z) < BOARD_Z + 1);
      const key = mood === GROUND ? 'box ground' : `${s === 'box' || s === 'ball' ? s : 'rod'} ${near ? '' : `${Math.round(x / 30)} ${Math.round(z / 30)}`}`;
      if (!areas.has(key)) areas.set(key, []);
      areas.get(key).push(it);
    }
    for (const [key, list] of areas) {
      const flat = key === 'box ground', geo = SHAPES[key.split(' ')[0]].clone(), m = new THREE.InstancedMesh(geo, flat ? floor : mat, list.length);
      if (!flat) geo.setAttribute('mood', new THREE.InstancedBufferAttribute(new Float32Array(list.map((it) => it[9])), 1));
      list.forEach(([x, y, z, w, h, d, color, yaw, s], i) => {
        o.position.set(x, y, z); o.rotation.set(s === 'z' ? Math.PI / 2 : 0, yaw, s === 'x' ? Math.PI / 2 : 0);
        if (s === 'x') o.scale.set(h, w, d); else if (s === 'z') o.scale.set(w, d, h); else o.scale.set(w, h, d);
        o.updateMatrix();
        // Further back in the stands, under the roof, it is darker.
        const back = y > 0.3 && y < 40 ? Math.max(Math.abs(x) - BOARD_X, Math.abs(z) - BOARD_Z, 0) : 0;
        const own = y > 1 ? 0.97 + Math.random() * 0.05 : 1; // no two quite alike
        m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.set(color).multiplyScalar((ARENA === 'cage' ? 1 : 1 - Math.min(0.42, back * 0.013)) * own));
      });
      m.receiveShadow = true;
      m.matrixAutoUpdate = false;
      if (key.endsWith(' ')) m.name = 'near'; // and the long rows and roofs of the stands
      all.add(m);
    }
    return all;
  }
}
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const SKINS = ['#f1c7a5', '#d9a47c', '#a86f4c', '#7a4b31'];

function markings(b, color) {
  const w = 0.14, y = 0.01;
  const lineX = (x0, x1, z) => b.add((x0 + x1) / 2, y, z, Math.abs(x1 - x0) + w, 0.02, w, color);
  const lineZ = (z0, z1, x) => b.add(x, y, (z0 + z1) / 2, w, 0.02, Math.abs(z1 - z0) + w, color);
  const rect = (x0, z0, x1, z1) => { lineX(x0, x1, z0); lineX(x0, x1, z1); lineZ(z0, z1, x0); lineZ(z0, z1, x1); };
  const arc = (cx, cz, r, a0, a1) => {
    const n = Math.max(4, Math.ceil((r * (a1 - a0)) / 0.5));
    for (let i = 0; i < n; i++) {
      const a = a0 + ((i + 0.5) / n) * (a1 - a0);
      b.add(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r, w, 0.02, (r * (a1 - a0)) / n + 0.03, color, -a);
    }
  };
  rect(-HALF_L, -HALF_W, HALF_L, HALF_W);
  lineZ(-HALF_W, HALF_W, 0);
  arc(0, 0, CIRCLE_R, 0, Math.PI * 2);
  b.rod(0, y, 0, 0.45, 0.02, 0.45, color, true);
  for (const s of [-1, 1]) {
    const gx = s * HALF_L;
    rect(gx, -BOX_W / 2, gx - s * BOX_DEPTH, BOX_W / 2);
    b.rod(gx - s * PEN_SPOT, y, 0, 0.35, 0.02, 0.35, color, true);
    if (ARENA === 'cage') continue;
    rect(gx, -SIX_W / 2, gx - s * SIX_DEPTH, SIX_W / 2);
    const a = Math.acos((BOX_DEPTH - PEN_SPOT) / CIRCLE_R), mid = s < 0 ? 0 : Math.PI;
    arc(gx - s * PEN_SPOT, 0, CIRCLE_R, mid - a, mid + a);
  }
}

function goals(b) {
  const white = '#ffffff', net = '#c9d4de', t = POST_R * 2, n = 0.035, gap = 0.5;
  for (const s of [-1, 1]) {
    const gx = s * HALF_L, bx = gx + s * GOAL_DEPTH, mx = gx + (s * GOAL_DEPTH) / 2;
    for (const z of [-GOAL_W / 2, GOAL_W / 2]) {
      b.rod(gx, GOAL_H / 2, z, t, GOAL_H, t, white);
      for (let y = 0; y <= GOAL_H; y += gap) b.add(mx, y, z, GOAL_DEPTH, n, n, net);
      for (let x = gap; x <= GOAL_DEPTH; x += gap) b.add(gx + s * x, GOAL_H / 2, z, n, GOAL_H, n, net);
    }
    b.rod(gx, GOAL_H, 0, t, t, GOAL_W + t, white);
    for (let z = -GOAL_W / 2; z <= GOAL_W / 2; z += gap) { b.add(bx, GOAL_H / 2, z, n, GOAL_H, n, net); b.add(mx, GOAL_H, z, GOAL_DEPTH, n, n, net); }
    for (let y = 0; y <= GOAL_H; y += gap) b.add(bx, y, 0, n, n, GOAL_W, net);
  }
}

function stadium(b, clubs) {
  b.add(0, -0.6, 0, 400, 1, 400, '#4c6b41'); b.are(GROUND);
  b.add(0, -0.06, 0, HALF_L * 2 + 20, 0.1, HALF_W * 2 + 16, '#2f8a3a'); b.are(GROUND);
  const [{ ground }] = clubs, [home, away] = clubs.map(mainColour), trim = secondColour(clubs[0]), { tiers, roof, bowl, mow } = ground;
  const stripes = mow === 'wide' ? 10 : 18, sw = (HALF_L * 2) / stripes, rows = mow === 'checks' ? 12 : 1, rh = (HALF_W * 2 + 6) / rows;
  for (let i = 0; i < stripes; i++) for (let j = 0; j < rows; j++) if ((i + j) % 2 === 0) { b.add(-HALF_L + (i + 0.5) * sw, -0.045, -HALF_W - 3 + (j + 0.5) * rh, sw, 0.1, rh, '#3c9c46'); b.are(GROUND); }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    b.rod(sx * HALF_L, 0.75, sz * HALF_W, 0.07, 1.5, 0.07, '#ffffff');
    b.add(sx * HALF_L + 0.2, 1.35, sz * HALF_W, 0.4, 0.3, 0.05, '#ffcf33');
  }
  const ads = [home, '#1c1c1c', trim, '#0e6b3a'], print = ['#e8e8e4', '#ffd21f', '#33363c', '#e8e8e4']; // boards: with something like words on them, and a dark rim
  let k = 0;
  for (let x = -HALF_L; x < HALF_L; x += 7.5) for (const s of [-1, 1]) {
    const n = k++ >> 1 & 3;
    b.add(x + 3.75, 0.45, s * BOARD_Z, 7.4, 0.9, 0.2, ads[n]); b.add(x + 3.75, 0.92, s * BOARD_Z, 7.4, 0.05, 0.22, '#22252b'); b.add(x + 3.75 + (n - 1.5) * 0.3, 0.47, s * (BOARD_Z - 0.1), 3.6 + n * 0.5, 0.3, 0.05, print[n]);
  }
  for (let z = -HALF_W; z < HALF_W; z += 8.5) for (const s of [-1, 1]) {
    const n = k++ >> 1 & 3;
    b.add(s * BOARD_X, 0.45, z + 4.25, 0.2, 0.9, 8.4, ads[n]); b.add(s * BOARD_X, 0.92, z + 4.25, 0.22, 0.05, 8.4, '#22252b'); b.add(s * (BOARD_X - 0.1), 0.47, z + 4.25, 0.05, 0.3, 3.6 + n * 0.5, print[n]);
  }

  // Stepped stands with a boxy crowd, sized like the home club's ground. The
  // camera sits in side 1, the main stand: big and covered everywhere.
  const shirts = ['#e6e6e6', '#3d5a80', trim, '#2a2a2a'];
  const depth = 2, rise = 1.5;
  let far = 0;
  for (const side of [0, 1, 2, 3]) {
    const alongX = side < 2, s = side % 2 ? 1 : -1;
    const ROWS = [0, 6, 11, 16][side === 1 ? Math.max(2, tiers) : alongX || bowl ? tiers : Math.max(1, tiers - 1)];
    const covered = side === 1 || roof === 'all' || (roof === 'sides' && alongX);
    const len = (alongX ? HALF_L : HALF_W) * 2 + 20, edge = (alongX ? BOARD_Z : BOARD_X) + 4, tall = 1.2 + ROWS * rise;
    const put = (u, y, out, w, h, d, color, how = 'add') => (alongX ? b[how](u, y, s * (edge + out), w, h, d, color) : b[how](s * (edge + out), y, u, d, h, w, color));
    for (let r = 0; r < ROWS; r++) {
      const top = 1.2 + r * rise, out = r * depth + depth / 2, wide = len + (bowl && alongX ? out * 2 : 0); // a bowl fills its corners
      put(0, top / 2, out, wide, top, depth, r % 2 ? '#8d8f94' : '#7c7e84');
      for (let u = -wide / 2 + 1; u < wide / 2; u += 1.7) {
        if (Math.random() < 0.12) continue;
        const x = u + Math.random() * 0.4;
        // The away fans have a corner of one end.
        const guest = side === 3 && u > len * 0.15;
        if (side === 3 && Math.abs(u - len * 0.15) < 2) { // an empty strip beside them, with stewards
          if (r % 2 === 0 && u > len * 0.15 - 0.85 && u <= len * 0.15 + 0.85) { put(u, top + 0.5, out, 0.7, 1, 0.5, '#d8e028'); put(u, top + 1.25, out, 0.5, 0.5, 0.5, SKINS[1], 'ball'); }
          continue;
        }
        put(x, top + 0.5, out, 0.95, 1, 0.6, Math.random() < 0.6 ? (guest ? away : home) : pick(shirts), 'ball');
        put(x, top + 1.25, out, 0.5, 0.5, 0.5, pick(SKINS), 'ball');
        b.are(guest ? AWAY : HOME, 2);
      }
    }
    // Flags, but none in the main stand, where the television camera is.
    for (let i = 0; i < (side === 1 ? 0 : 5); i++) {
      const u = len * (i * 0.2 - 0.42 + Math.random() * 0.04), r = 1 + Math.floor(Math.random() * 4), y = 1.2 + r * rise, out = r * depth + depth / 2, guest = side === 3 && u > len * 0.15;
      put(u, y + 1.7, out, 0.08, 3.4, 0.08, '#8f9298');
      put(u + 1.1, y + 2.9, out, 2.1, 1.3, 0.08, guest ? away : home); put(u + 1.1, y + 2.9, out, 2.12, 0.4, 0.12, guest ? secondColour(clubs[1]) : trim);
      b.are(FLAG, 2);
    }
    const back = ROWS * depth;
    put(0, (tall + 5) / 2, back + 0.5, len, tall + 5, 1, '#8f9298');
    put(0, tall + 4, back, len, 1.6, 0.4, home);
    if (covered) {
      const lip = Math.min(7, back - 5);
      put(0, tall + 6, (back + lip) / 2, len, 0.6, back - lip, '#c9c6bb');
      put(0, tall + 6, lip, len, 1.6, 0.4, home);
    }
    far = Math.max(far, back);
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    b.rod(sx * (HALF_L + far + 6), 20, sz * (HALF_W + far + 12), 1.6, 40, 1.6, '#8f9298');
    b.add(sx * (HALF_L + far + 5), 42, sz * (HALF_W + far + 11), 8, 5, 1.2, '#fff6dd', sx * sz * 0.7);
  }
}

function cage(b) {
  b.add(0, STREET - 0.5, 0, 1000, 1, 1000, '#77756f');
  b.add(0, (STREET - 0.1) / 2, 0, ROOF.x * 2, -0.1 - STREET, ROOF.z * 2, '#8f8b84'); // the tower it stands on
  b.add(0, -0.06, 0, HALF_L * 2 + 1.2, 0.1, HALF_W * 2 + 1.2, '#4d7ba3'); b.are(GROUND);
  for (const s of [-1, 1]) { b.add(s * (HALF_L - BOX_DEPTH / 2), -0.045, 0, BOX_DEPTH, 0.1, BOX_W, '#c96a4a'); b.are(GROUND); }
  const paint = ['#191919', '#D97757', '#6A9BCC', '#FAF9F5', '#788C5D'], steel = '#4c5257';
  let k = 0;
  const g = GOAL_W / 2 + 0.1;
  const side = (alongX, at, a, c, low) => {
    const len = c - a, mid = (a + c) / 2;
    const put = (u, y, w, h, color, t = 0.08, how = 'add') => (alongX ? b[how](u, y, at, w, h, t, color) : b[how](at, y, u, t, h, w, color));
    if (low < 1) { const n = Math.max(1, Math.round(len / 4)); for (let i = 0; i < n; i++) put(a + (len * (i + 0.5)) / n, 0.45, len / n - 0.03, 0.9, paint[k++ % 5]); }
    for (let y = Math.max(0.95, low); y <= CAGE_H + 0.01; y += 1) put(mid, y, len, 0.04, steel, 0.04);
    for (let u = a; u <= c + 0.01; u += 2) put(u, (CAGE_H + low) / 2, 0.08, CAGE_H - low, steel, 0.08, 'rod');
  };
  for (const s of [-1, 1]) {
    side(true, s * (HALF_W + 0.12), -HALF_L, HALF_L, 0);
    side(false, s * (HALF_L + 0.12), -HALF_W, -g, 0); side(false, s * (HALF_L + 0.12), g, HALF_W, 0);
    side(false, s * (HALF_L + 0.12), -g, g, GOAL_H + 0.08);
  }
  // The city, with window blocks on the sides that face you
  TOWERS.forEach(([x, z, w, d, top], n) => {
    b.add(x, (top + STREET) / 2, z, w, top - STREET, d, FACADES[n % 6]);
    if (Math.max(Math.abs(x) / 47, Math.abs(z) / 41) > 2.5) return;
    for (let y = top - 2; y > Math.max(STREET, top - 24); y -= 4) for (let u = -0.36; u <= 0.37; u += 0.24) {
      const c = Math.random() < 0.4 ? '#ffd38a' : '#46586a';
      if (z) b.add(x + u * w, y, z - Math.sign(z) * d / 2, 2.4, 2, 0.4, c);
      if (x) b.add(x - Math.sign(x) * w / 2, y, z + u * d, 0.4, 2, 2.4, c);
    }
  });
  for (const s of [-1, 1]) { b.add(0, ROOF.wall / 2, s * (ROOF.z - 0.18), ROOF.x * 2, ROOF.wall, 0.35, '#a5583f'); b.add(s * (ROOF.x - 0.18), ROOF.wall / 2, 0, 0.35, ROOF.wall, ROOF.z * 2 - 0.7, '#a5583f'); }
  b.add(HUT.x, HUT.h / 2, HUT.z, HUT.w, HUT.h, HUT.d, '#b5684f'); b.add(HUT.x, HUT.h + 0.1, HUT.z, HUT.w + 0.4, 0.2, HUT.d + 0.4, '#cfc8b8'); b.add(HUT.x + 1.2, 1.05, HUT.z + HUT.d / 2, 1.1, 2.1, 0.1, '#2c2e31');
  for (const x of [-1, 1]) for (const z of [-1, 1]) b.rod(TANK.x + x * 1.1, TANK.legs / 2, TANK.z + z * 1.1, 0.2, TANK.legs, 0.2, steel);
  b.rod(TANK.x, TANK.legs + TANK.h / 2, TANK.z, TANK.r * 1.8, TANK.h, TANK.r * 1.8, '#7c5a3f', true); b.rod(TANK.x, TANK.legs + TANK.h + 0.3, TANK.z, TANK.r * 1.3, 0.6, TANK.r * 1.3, '#2c2e31', true);
  for (const [x, z] of FANS) { b.add(x, 0.7, z, 2.2, 1.4, 1.4, '#b9bec2'); b.rod(x, 1.42, z, 0.9, 0.06, 0.9, '#2c2e31', true); }
  for (const [x, z] of PLANTERS) { const [w, d] = Math.abs(x) < 20 ? [2.6, 0.8] : [0.8, 2.6]; b.add(x, 0.28, z, w, 0.55, d, '#7c5a3f'); b.ball(x, 0.85, z, w * 0.9, 0.7, d * 0.9, '#5f8d45'); }
  for (const [x, z] of [[-HALF_L - 1, 1], [-HALF_L - 1, -1], [0, -1], [HALF_L + 1, -1], [HALF_L + 1, 1]]) b.rod(x, 3.8, z * (HALF_W + 1.2), 0.16, 7.6, 0.16, steel);
  for (const [x, y, z] of bulbs(HALF_L, HALF_W)) b.ball(x, y, z, 0.16, 0.16, 0.16, '#ffe9bd');
  for (let i = 0; i < 56; i++) {
    const s = i % 2 ? 1 : -1, u = Math.random() * 2 - 1, off = 1 + Math.random() * 1.6;
    const [x, z] = i % 4 < 2 ? [u * (HALF_L - 1), s * (HALF_W + off)] : [s * (HALF_L + off + 1.4), u * (HALF_W - 1)];
    b.rod(x, 0.4, z, 0.4, 0.8, 0.3, pick(['#2b3440', '#3d3d3a', '#5a4a3a']));
    b.ball(x, 1.12, z, 0.5, 0.65, 0.32, pick(['#D97757', '#6A9BCC', '#788C5D', '#E8E6DC', '#e0b94f']));
    b.ball(x, 1.6, z, 0.28, 0.3, 0.28, pick(SKINS));
    b.are(BOTH, 3);
  }
}

/** Same interface as buildWorld in world.js. round: balls and tubes instead of boxes. */
export function buildBlockWorld(clubs, round = false) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color();
  scene.fog = new THREE.Fog('#000000', 160, 420);
  const isCage = ARENA === 'cage', key = ([home, away]) => [home.id, ...[home, away].flatMap((c) => [mainColour(c), secondColour(c)])].join();
  let venue = null, dressed = null;
  const build = (playing) => {
    if (venue) { venue.removeFromParent(); for (const m of venue.children) { m.material.dispose(); m.geometry.dispose(); m.dispose(); } }
    const b = new Blocks(round);
    if (isCage) cage(b); else stadium(b, playing);
    goals(b);
    markings(b, '#ffffff');
    venue = b.mesh();
    scene.add(venue);
    dressed = key(playing);
  };
  build(clubs);
  const sky = new Blocks(round);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2, r = 190 + (i % 3) * 40, y = 75 + (i % 4) * 16;
    sky.ball(Math.cos(a) * r, y, Math.sin(a) * r, 40, round ? 13 : 6, 22, '#ffffff'); sky.ball(Math.cos(a) * r + 6, y + 6, Math.sin(a) * r, 20, round ? 14 : 6, 14, '#ffffff');
  }
  const clouds = sky.mesh();
  for (const m of clouds.children) m.material.fog = false;
  scene.add(clouds);

  // A strong light with shadows of the players, a weak one from the other side, and the sky.
  const hemi = new THREE.HemisphereLight(), sun = new THREE.DirectionalLight(), rim = new THREE.DirectionalLight();
  rim.position.set(45, 35, -30);
  sun.castShadow = true;
  shadowArea(sun, false);
  scene.add(hemi, sun, sun.target, rim);
  // Paler towards the horizon.
  const dome = new THREE.SphereGeometry(450, 16, 12); dome.setAttribute('color', new THREE.BufferAttribute(new Float32Array(dome.attributes.position.count * 3), 3));
  const air = new THREE.Mesh(dome, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, depthWrite: false, fog: false }));
  air.renderOrder = -3;
  scene.add(air);
  const under = contacts(scene, [[45, 35, -30, 0.16]]);
  let now = airAt(1), stands = false, casts = null;
  const wide = () => stands && now.isSun && !isCage;
  function shadows() { casts = wide(); shadowArea(sun, casts); for (const m of venue.children) m.castShadow = casts && m.name === 'near'; }

  const part = (geo, color, extra) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, fog: false, ...extra })); scene.add(m); return m; };
  const flat = (m) => { m.rotation.x = -Math.PI / 2; return m; };
  /** Square outline, or a circle; `half` is the distance from the centre to an outer edge. */
  const frame = (half, thick) => (round ? new THREE.RingGeometry(half - thick, half, 28) : new THREE.RingGeometry((half - thick) * Math.SQRT2, half * Math.SQRT2, 4, 1, Math.PI / 4));
  const clear = { transparent: true, depthWrite: false, side: THREE.DoubleSide };

  // White, with coloured panels (or two faces of the cube) so you see it roll.
  const size = BALL_R * 1.7, ends = '#D97757', white = '#ffffff';
  const ballMesh = round
    ? new THREE.Mesh(plainBall(BALL_R), new THREE.MeshLambertMaterial({ vertexColors: true }))
    : new THREE.Mesh(new THREE.BoxGeometry(size, size, size), [ends, ends, white, white, white, white].map((color) => new THREE.MeshLambertMaterial({ color })));
  ballMesh.castShadow = true;
  scene.add(ballMesh);
  const blob = flat(part(round ? new THREE.CircleGeometry(BALL_R * 1.1, 16) : new THREE.PlaneGeometry(BALL_R * 2.2, BALL_R * 2.2), '#000000', { ...clear, opacity: 0.35 }));
  const ring = flat(part(frame(0.75, 0.2), '#D97757', clear));
  ring.visible = false;
  const marker = part(round ? new THREE.SphereGeometry(0.22, 14, 10) : new THREE.BoxGeometry(0.35, 0.35, 0.35), '#D97757');
  marker.rotation.set(Math.PI / 4, 0, Math.PI / 4);
  const meRing = flat(part(frame(0.6, 0.12), '#FAF9F5', clear));
  const landing = part(frame(1, 0.3), '#FAF9F5', { ...clear, opacity: 0.85 }); // where a high ball comes down
  landing.rotation.x = -Math.PI / 2; landing.visible = false;
  const aimDot = part(frame(0.2, 0.08), '#ffffff', { ...clear, opacity: 0.8, depthTest: false });
  aimDot.renderOrder = 10;
  aimDot.visible = false;

  return {
    scene, sun, ballMesh, blob, ring, landing, marker, meRing, aimDot, skyTime: { value: 0 },
    get lightFrom() { return now.from; }, get air() { return now; },
    /** Move to the home club's ground, with both sets of fans in their colours. */
    setClubs(playing) { if (!isCage && key(playing) !== dressed) { build(playing); shadows(); } },
    setStands(on) { stands = on; shadows(); },
    get wide() { return wide(); },
    /** Between a day match (k = 0) and a night match (1). slowly: a small step during a match. */
    setAir(k, slowly = false) {
      now = airAt(k);
      const c = new THREE.Color(), { position: p, color } = dome.attributes;
      for (let i = 0; i < p.count; i++) { const h = Math.max(0, p.getY(i) / 330); c.lerpColors(now.low, now.top, Math.min(1, h) ** 0.7); color.setXYZ(i, c.r, c.g, c.b); }
      color.needsUpdate = true;
      tone(hemi.color, k, '#d3e5ff', '#cbbccb', '#92a8ea'); tone(hemi.groundColor, k, '#a9b892', '#7f7a62', '#3b5a44'); hemi.intensity = through(k, 1.4, 1.3, 1.05);
      setLight(now, sun, scene.fog, through(k, 3.3, 3.3, 2.5));
      rim.color.set('#d7e5ff'); rim.intensity = 0.2 + now.lamps * 0.9;
      under.night = now.night;
      clouds.visible = k < 0.7; for (const m of clouds.children) tone(m.material.color, k, '#ffffff', '#d8a68c', '#2a3350');
      if (!slowly || casts !== wide()) shadows();
    },
  };
}

// ---------------------------------------------------------------- players
const all = (bone) => () => [[bone, 1]];
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
/** Pictures of kits are cut for the real shirt or shorts, which reach from `top` down to `low` (body.js). i: which half of a picture for two limbs. */
const onKit = (g, y, top, low, i) => {
  const { position: p, uv } = g.attributes;
  for (let k = 0; k < p.count; k++) uv.setXY(k, i === null ? uv.getX(k) : (uv.getX(k) + i) / 2, Math.max(0, Math.min(1, (p.getY(k) + y - low) / (top - low))));
  return g;
};
/** A box with such a picture round its four sides, from the middle of one side to the front, the other side and the back. */
const crate = (w, h, d, ...at) => {
  const pos = [], nor = [], uv = [], idx = [], x = w / 2, y = h / 2, z = d / 2, s = w / (w + d) / 4;
  const quad = (points, n) => { const o = pos.length / 3; for (const [u, ...p] of points) { pos.push(...p); nor.push(...n); uv.push(u, 0); } idx.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  const round = [[0, 0, z], [s, x, z], [0.5 - s, x, -z], [0.5 + s, -x, -z], [1 - s, -x, z], [1, 0, z]];
  round.slice(1).forEach(([u1, x1, z1], k) => {
    const [u0, x0, z0] = round[k], l = Math.hypot(x1 - x0, z1 - z0);
    quad([[u0, x0, -y, z0], [u1, x1, -y, z1], [u1, x1, y, z1], [u0, x0, y, z0]], [(z0 - z1) / l, 0, (x1 - x0) / l]);
  });
  for (const e of [1, -1]) quad([[0.01, x, e * y, z * e], [0.01, x, e * y, -z * e], [0.01, -x, e * y, -z * e], [0.01, -x, e * y, z * e]], [0, e, 0]); // top and bottom in one colour
  const g = new THREE.BufferGeometry();
  for (const [name, list, size] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2]]) g.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
  g.setIndex(idx);
  return onKit(g, ...at);
};
const SHIRT = [0.612, -0.094, null], SLEEVE = [0.03, -0.216], SHORTS = [0.07, -0.301], SOCK = [-0.055, -0.445];
/** The shirt is tucked in: its hem stays on the hips however the chest leans, or the shorts would come through it at every step. */
const tucked = (x, y) => { const k = Math.max(0, Math.min(1, (-0.05 - y) / 0.18)); return [['hips', k], ['chest', 1 - k]]; };
const upper = [
  ['shirt', crate(0.25, 0.59, 0.42, 0.275, ...SHIRT), 'chest', tucked, [0, 0.005, 0]],
  ['trim', box(0.26, 0.05, 0.2), 'chest', all('chest'), [0, 0.31, 0]],
  ['skin', box(0.25, 0.27, 0.25), 'head', all('head'), [0, 0, 0]],
  ['skin', box(0.05, 0.06, 0.05), 'head', all('head'), [0.14, -0.02, 0]],
];
const lower = [];
[-1, 1].forEach((side, i) => {
  upper.push(
    ['dark', box(0.02, 0.05, 0.05), 'head', all('head'), [0.125, 0.03, side * 0.06]],
    [i ? 'sleeve2' : 'sleeve', crate(0.15, 0.24, 0.14, -0.06, ...SLEEVE, i), `arm${i}`, all(`arm${i}`), [0, -0.06, side * 0.06]],
    ['arm', box(0.11, 0.16, 0.1), `arm${i}`, all(`arm${i}`), [0, -0.24, side * 0.06]],
    ['arm', box(0.1, 0.25, 0.1), `elbow${i}`, all(`elbow${i}`), [0, -0.11, side * 0.06]],
    ['hand', box(0.11, 0.11, 0.11), `hand${i}`, all(`hand${i}`), [0, -0.04, side * 0.06]],
  );
  lower.push(
    ['shorts', crate(0.24, 0.12, 0.2, -0.005, ...SHORTS, i), 'hips', all('hips'), [0, -0.065, side * 0.1]], // the top of them, on the hips
    ['shorts', crate(0.23, 0.28, 0.18, -0.11, ...SHORTS, i), `leg${i}`, all(`leg${i}`), [0, -0.11, 0]],
    ['skin', box(0.15, 0.24, 0.14), `leg${i}`, all(`leg${i}`), [0, -0.33, 0]],
    ['socks', crate(0.14, 0.4, 0.13, -0.2, ...SOCK, i), `knee${i}`, all(`knee${i}`), [0, -0.2, 0]],
    ['boots', box(0.2, 0.11, 0.13), `foot${i}`, all(`foot${i}`), [0.02, -0.02, 0]],
    ['boots', box(0.1, 0.08, 0.13), `toe${i}`, all(`toe${i}`), [0.06, 0.015, 0]],
  );
});
const UPPER_SLOTS = ['shirt', 'trim', 'skin', 'hair', 'dark', 'arm', 'hand', 'sleeve', 'sleeve2'], LOWER_SLOTS = ['shorts', 'skin', 'socks', 'boots'];
const tufts = (make, list) => list.map(([x, y, z]) => ['hair', make(), 'head', all('head'), [x, y, z]]);
const flatTop = [['hair', box(0.28, 0.08, 0.28), 'head', all('head'), [-0.01, 0.15, 0]], ['hair', box(0.06, 0.2, 0.28), 'head', all('head'), [-0.13, 0.05, 0]]];
/** Crop, textured, bun, dreads, bald: the order of HAIR in body.js. */
const BLOCK_HAIR = [
  flatTop,
  [...flatTop, ...tufts(() => box(0.1, 0.07, 0.1), [[0.09, 0.2, -0.08], [0.06, 0.21, 0.07], [-0.06, 0.2, -0.02], [-0.09, 0.2, 0.1], [-0.02, 0.21, -0.11]])],
  [...flatTop, ...tufts(() => box(0.12, 0.12, 0.12), [[-0.17, 0.17, 0]])],
  [...flatTop, ...tufts(() => box(0.055, 0.2, 0.055), [-0.1, -0.02, 0.06].flatMap((x) => [[x, 0.07, -0.15], [x, 0.07, 0.15]])), ...tufts(() => box(0.055, 0.26, 0.055), [-0.1, 0, 0.1].map((z) => [-0.17, 0.02, z])), ...tufts(() => box(0.06, 0.05, 0.06), [[0.13, 0.17, -0.08], [0.13, 0.17, 0.02], [0.08, 0.2, 0.09]])],
  [],
];
const BLOCKS = [upper, skinned(lower, LOWER_SLOTS), BLOCK_HAIR, []];

// The same people, rounded: a ball for a head, a bean for a body, sausages for limbs.
const oval = (w, h, d) => new THREE.SphereGeometry(0.5, 14, 10).scale(w, h, d);
const bean = (w, h, d) => { const r = Math.max(w, d) / 2; return new THREE.CapsuleGeometry(r, Math.max(0.001, h - r * 2), 4, 12).scale(w / 2 / r, 1, d / 2 / r); };
/** The same bean with a kit's picture round it; turned, so that it starts where it should. */
const printed = (w, h, d, ...at) => onKit(bean(d, h, w).rotateY(Math.PI / 2), ...at);
const cap = () => new THREE.SphereGeometry(0.152, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.47).rotateZ(0.42);
const roundUpper = [
  ['shirt', printed(0.29, 0.66, 0.46, 0.27, ...SHIRT), 'chest', tucked, [0, 0, 0]],
  ['trim', oval(0.19, 0.08, 0.2), 'chest', all('chest'), [0, 0.32, 0]],
  ['skin', oval(0.28, 0.3, 0.28), 'head', all('head'), [0, 0.005, 0]],
  ['skin', oval(0.055, 0.055, 0.055), 'head', all('head'), [0.142, -0.015, 0]],
];
const roundLower = [];
[-1, 1].forEach((side, i) => {
  roundUpper.push(
    ['dark', oval(0.025, 0.045, 0.04), 'head', all('head'), [0.127, 0.03, side * 0.05]],
    [i ? 'sleeve2' : 'sleeve', printed(0.16, 0.3, 0.16, -0.07, ...SLEEVE, i), `arm${i}`, all(`arm${i}`), [0, -0.07, side * 0.05]],
    ['arm', bean(0.11, 0.28, 0.11), `arm${i}`, all(`arm${i}`), [0, -0.2, side * 0.055]],
    ['arm', bean(0.1, 0.32, 0.1), `elbow${i}`, all(`elbow${i}`), [0, -0.11, side * 0.06]],
    ['hand', oval(0.13, 0.14, 0.12), `hand${i}`, all(`hand${i}`), [0, -0.04, side * 0.06]],
  );
  roundLower.push(
    ['shorts', printed(0.28, 0.3, 0.24, 0.02, ...SHORTS, i), 'hips', all('hips'), [0, -0.04, side * 0.08]],
    ['shorts', printed(0.22, 0.34, 0.2, -0.11, ...SHORTS, i), `leg${i}`, all(`leg${i}`), [0, -0.11, 0]],
    ['skin', bean(0.15, 0.36, 0.15), `leg${i}`, all(`leg${i}`), [0, -0.31, 0]],
    ['socks', printed(0.135, 0.46, 0.135, -0.2, ...SOCK, i), `knee${i}`, all(`knee${i}`), [0, -0.2, 0]],
    ['boots', oval(0.24, 0.12, 0.13), `foot${i}`, all(`foot${i}`), [0.03, -0.015, 0]],
    ['boots', oval(0.15, 0.09, 0.125), `toe${i}`, all(`toe${i}`), [0.03, 0.012, 0]],
  );
});
const oneCap = [['hair', cap(), 'head', all('head'), [-0.004, 0.012, 0]]];
/** Places round the head: `a` from the front, `r` out, `y` up. */
const around = (r, y, ...at) => at.flatMap((a) => (a === 0 || a === 180 ? [a] : [a, -a])).map((a) => [Math.cos(a * Math.PI / 180) * r, y, Math.sin(a * Math.PI / 180) * r]);
const ROUND_HAIR = [
  oneCap,
  [...oneCap, ...tufts(() => oval(0.1, 0.075, 0.1), [[0, 0.155, 0], ...around(0.085, 0.135, 0, 60, 120, 180)])],
  [...oneCap, ...tufts(() => oval(0.12, 0.12, 0.12), [[-0.15, 0.12, 0]])],
  [...oneCap, ...tufts(() => bean(0.048, 0.2, 0.048), around(0.147, 0.0, 95, 118, 141, 164)), ...tufts(() => bean(0.045, 0.12, 0.045), around(0.14, 0.065, 48, 72)), ...tufts(() => oval(0.075, 0.06, 0.075), [[0, 0.155, 0], ...around(0.085, 0.14, 0, 60, 120, 180)])],
  [],
];
const ROUND = [roundUpper, skinned(roundLower, LOWER_SLOTS), ROUND_HAIR, []];
/** With no hair on top the head is lower, or the forehead would be huge: the chin stays where it is. */
const bare = ([slot, geo, bone, w, [x, y, z]]) => { const g = geo.clone().scale(1, 0.83, 1); geo.computeBoundingBox(); return [slot, g, bone, w, [x, y + geo.boundingBox.min.y * 0.17, z]]; };
const isSkull = ([slot, , bone, , at]) => slot === 'skin' && bone === 'head' && at[0] === 0;
/** Head, chest and arms with that hair, made the first time somebody has it. */
const upperOf = (kind, hair) => (kind[3][hair] ||= skinned([...(kind[2][hair].length ? kind[0] : kind[0].map((p) => (isSkull(p) ? bare(p) : p))), ...kind[2][hair]], UPPER_SLOTS));
/** One shape for the shadow of everybody in these. */
export const blockCaster = (round) => (casters[round] ||= caster([upperOf(round ? ROUND : BLOCKS, 0), (round ? ROUND : BLOCKS)[1]], 0.05));
const casters = {};
export const blockMaterial = lowShade(new THREE.MeshLambertMaterial({ vertexColors: true }));

/**
 * Boxy or round body in one player's colours: { upper, lower }, one material
 * each. `prints` are the slots with a picture on them: they are left white, as groups 1, 2... in that order.
 * drawn: the shirt has a pattern, from the picture in players.js that has white on its right for all the rest.
 */
export function blockBody(colors, round, prints = [], hair = 0, drawn = false) {
  const paint = (geo, slots) => {
    const g = geo.clone(), c = new THREE.Color(), rgb = new Float32Array(g.attributes.position.count * 3), { uv } = g.attributes, onShirt = new Set();
    g.clearGroups();
    for (const { start, count, materialIndex } of geo.groups) {
      const slot = slots[materialIndex], print = prints.indexOf(slot.replace('2', '')) + 1, shirt = drawn && slot === 'shirt'; // both sleeves are one picture
      const last = g.groups[g.groups.length - 1];
      if (last?.materialIndex === print) last.count += count; else if (prints.length) g.addGroup(start, count, print); // as few draws as can be
      c.set(print || shirt ? '#ffffff' : colors[slot]);
      for (let i = start; i < start + count; i++) { c.toArray(rgb, g.index.array[i] * 3); if (shirt) onShirt.add(g.index.array[i]); }
    }
    g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    if (drawn) for (let i = 0; i < uv.count; i++) if (onShirt.has(i)) uv.setX(i, uv.getX(i) * 0.75); else uv.setXY(i, 0.91, 0.5);
    return g;
  };
  const kind = round ? ROUND : BLOCKS;
  return { upper: paint(upperOf(kind, hair), UPPER_SLOTS), lower: paint(kind[1], LOWER_SLOTS) };
}
