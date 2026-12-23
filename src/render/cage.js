import * as THREE from 'three';
import { ROOF, STREET, FACADES, TOWERS, HUT, TANK, FANS, PLANTERS, bulbs } from './rooftop.js';
import { drawLines } from './lines.js';
import { cloudy, grain, numbers } from './grain.js';
import { CROWD } from './crowd.js';
import { AIR, lightGround, ramp, through, tone } from './air.js';
import { HALF_L, HALF_W, GOAL_W, GOAL_H, BOX_DEPTH, BOX_W, CIRCLE_R, CAGE_H } from '../sim/constants.js';

// The cage: a small court fenced in with mesh, on a roof high above the city.
const PPM = 40;
const MARGIN = 0.6;
const white = new THREE.Color('#ffffff');

function tex(c, repeat = false) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }

function courtTexture() {
  const [c, g] = canvas((HALF_L + MARGIN) * 2 * PPM, (HALF_W + MARGIN) * 2 * PPM);
  const X = (x) => (x + HALF_L + MARGIN) * PPM, Z = (z) => (z + HALF_W + MARGIN) * PPM;
  g.fillStyle = '#4d7ba3'; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#c96a4a';
  for (const s of [-1, 1]) g.fillRect(X(s < 0 ? -HALF_L : HALF_L - BOX_DEPTH), Z(-BOX_W / 2), BOX_DEPTH * PPM, BOX_W * PPM);
  g.beginPath(); g.arc(X(0), Z(0), CIRCLE_R * PPM, 0, Math.PI * 2); g.fill();
  // Worn thin where the most is played: in front of the goals and in the middle
  for (const [x, z, rx, rz, n] of [[-HALF_L + 1.5, 0, 2.2, 2.6, 2600], [HALF_L - 1.5, 0, 2.2, 2.6, 2600], [0, 0, 3.4, 3.4, 2200]]) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.3, d = (Math.random() + Math.random()) * 0.8, w = 2 + Math.random() * 7;
      g.fillStyle = 'rgba(158,156,150,0.13)'; g.fillRect(X(x + Math.cos(a) * d * rx), Z(z + Math.sin(a) * d * rz), w, w * 0.6);
    }
  }
  // Where water has stood, and long cracks filled with tar
  for (let i = 0; i < 9; i++) { g.strokeStyle = 'rgba(225,228,225,0.07)'; g.lineWidth = 3 + Math.random() * 4; g.beginPath(); g.ellipse(Math.random() * c.width, Math.random() * c.height, 40 + Math.random() * 60, 25 + Math.random() * 40, Math.random() * 3, 0, 6.3); g.stroke(); }
  g.lineJoin = 'round';
  for (let i = 0; i < 5; i++) {
    let x = Math.random() * c.width, y = i % 2 ? 0 : c.height, a = i % 2 ? 1.57 : -1.57;
    g.strokeStyle = 'rgba(28,28,30,0.55)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 16; k++) { a += (Math.random() - 0.5) * 0.9; x += Math.cos(a) * 26; y += Math.sin(a) * 26; g.lineTo(x, y); }
    g.stroke();
  }
  // Speckle, scuffs and marks of shoes
  for (let i = 0; i < 26000; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.07)'; g.fillRect(Math.random() * c.width, Math.random() * c.height, 2, 2); }
  for (let i = 0; i < 110; i++) {
    g.strokeStyle = `rgba(20,20,20,${0.04 + Math.random() * 0.08})`; g.lineWidth = 1 + Math.random() * 3;
    const x = Math.random() * c.width, y = Math.random() * c.height, a = Math.random() * 6.3, l = 20 + Math.random() * 60;
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l, y + Math.sin(a) * l, x + Math.cos(a + 0.5) * l * 1.6, y + Math.sin(a + 0.5) * l * 1.6); g.stroke();
  }
  return tex(c);
}

/** How dull the court is: smoother where the paint is worn, so that the lamps only catch parts of it. */
function dullness() {
  const wide = cloudy(9), fine = cloudy(41);
  return numbers(256, (u, v) => { const a = 0.62 + 0.36 * Math.min(1, Math.max(0, wide(u, v) * 0.7 + fine(u, v) * 0.6 - 0.1)); return [a, a, a, 1]; });
}
/** Wire in diamonds: how much of each spot it covers. The colour is the material's, so that it does not get darker further away. */
function meshTexture() {
  return numbers(64, (u, v) => {
    const off = (t) => Math.abs(t - Math.round(t)) * Math.SQRT1_2, a = Math.min(1, Math.max(0, (0.029 - Math.min(off(u - v), off(u + v))) * 64 + 0.5));
    return [a, a, a, 1];
  });
}

function wallTexture(text, bg, fg) {
  const [c, g] = canvas(1024, 128);
  g.fillStyle = bg; g.fillRect(0, 0, 1024, 128);
  g.globalAlpha = 0.25; g.fillStyle = fg;
  for (let i = 0; i < 7; i++) { g.beginPath(); g.moveTo(i * 170 - 40, 128); g.lineTo(i * 170 + 50, 0); g.lineTo(i * 170 + 90, 0); g.lineTo(i * 170, 128); g.fill(); }
  g.globalAlpha = 1;
  g.font = 'italic bold 84px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 12; g.lineJoin = 'round'; g.strokeStyle = bg; g.strokeText(text, 512, 68); g.fillText(text, 512, 68);
  return tex(c);
}

// Two canvases with the same window grid: the wall, and which windows are lit.
function facadeTextures(wall, cols, rows) {
  const w = 48, h = 60, [c, g] = canvas(cols * w, rows * h), [e, l] = canvas(cols * 32, rows * 40), any = Math.random;
  const box = (x, y, a, b, fill) => { g.fillStyle = fill; g.fillRect(x, y, a, b); };
  box(0, 0, c.width, c.height, wall);
  for (let i = 0; i < 2600; i++) box(any() * c.width, any() * c.height, 2, 1.5, any() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.06)');
  l.fillStyle = '#000'; l.fillRect(0, 0, e.width, e.height);
  for (let y = 0; y < rows; y++) {
    box(0, y * h + h - 5, c.width, 3, 'rgba(255,255,255,0.14)'); box(0, y * h + h - 2, c.width, 3, 'rgba(0,0,0,0.22)'); // a ledge at every floor
    for (let x = 0; x < cols; x++) {
      const X = x * w + 12, Y = y * h + 15, lit = any() < 0.4;
      box(X - 3, Y - 3, 30, 37, 'rgba(255,255,255,0.28)'); // the frame
      const glass = g.createLinearGradient(0, Y, 0, Y + 31), tone = any() < 0.5 ? ['#34434f', '#5b7084'] : ['#3d4e5c', '#6f8597'];
      glass.addColorStop(0, tone[0]); glass.addColorStop(1, tone[1]); box(X, Y, 24, 31, glass);
      const in1 = any(); // a blind, curtains, or nothing
      if (in1 < 0.28) box(X, Y, 24, 5 + any() * 18, 'rgba(222,214,196,0.75)'); else if (in1 < 0.5) for (const q of [0, 18]) box(X + q, Y, 6, 31, 'rgba(196,180,160,0.6)');
      box(X, Y, 24, 4, 'rgba(0,0,0,0.35)'); box(X + 11, Y, 2, 31, 'rgba(235,235,230,0.5)'); // deep in the wall; two halves
      box(X - 4, Y + 32, 32, 3, 'rgba(235,232,225,0.55)'); box(X - 4, Y + 35, 32, 3, 'rgba(0,0,0,0.25)'); // sill
      if (any() < 0.12) { box(X + 2, Y + 24, 20, 11, '#b9bcbd'); box(X + 4, Y + 26, 16, 7, '#6f7375'); } // air conditioning
      if (any() < 0.3) box(X + any() * 24, Y + 38, 2, 14, 'rgba(0,0,0,0.1)'); // where the rain runs down
      if (!lit) continue;
      const u = x * 32 + 8, v = y * 40 + 10;
      l.fillStyle = ['#ffd38a', '#ffe7b8', '#f2b56b', '#cfe0ff'][Math.floor(any() * 4)]; l.fillRect(u, v, 16, 21);
      l.fillStyle = 'rgba(0,0,0,0.45)'; l.fillRect(u, v, 16, 3); l.fillRect(u + 7, v, 1.5, 21); if (in1 < 0.28) l.fillRect(u, v, 16, 10);
    }
  }
  return [tex(c, true), tex(e, true)];
}

/** One block of the city from above, as far as the next one: pavement round the house, and half of the streets on each side. In light greys: its colour is the material's. */
function streetTexture() {
  const N = 256, [c, g] = canvas(N, N), any = Math.random, box = (x, y, w, h, fill) => { g.fillStyle = fill; g.fillRect(x, y, w, h); };
  box(0, 0, N, N, '#a4a4a6');
  for (let i = 0; i < 2500; i++) box(any() * N, any() * N, 2, 2, any() < 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.08)');
  box(38, 38, N - 76, N - 76, '#8a8a8a'); box(40, 40, N - 80, N - 80, '#e6e3dc'); // kerb and pavement
  for (const at of [0, N - 1]) for (let i = 4; i < N; i += 16) { box(at, i, 1.5, 8, '#ffffff'); box(i, at, 8, 1.5, '#ffffff'); } // the middle of the road
  for (let i = 44; i < 90; i += 6) for (const q of [30, N - 38]) { box(q === 30 ? 4 : N - 34, i, 30, 3, 'rgba(255,255,255,0.7)'); box(i, q === 30 ? 4 : N - 34, 3, 30, 'rgba(255,255,255,0.7)'); }
  const paint = ['#d8d8d8', '#3a3d42', '#8f2f2a', '#2f4a74', '#f0f0ee', '#6f7478'];
  for (const [x, y, w, h] of [[26, 0, 9, 22], [N - 35, 0, 9, 22], [0, 26, 22, 9], [0, N - 35, 22, 9]]) for (let k = 100; k < N - 40; k += 26) if (any() < 0.6) { // parked cars
    const X = w < h ? x : k, Y = w < h ? k : y;
    box(X + 1.5, Y + 1.5, w, h, 'rgba(0,0,0,0.3)'); box(X, Y, w, h, paint[Math.floor(any() * 6)]); box(X + w * 0.2, Y + h * 0.2, w * 0.6, h * 0.6, 'rgba(20,24,30,0.55)');
  }
  return tex(c, true);
}
/** People at the fence who hop at a goal, whoever scores. */
function hopping(material) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { crowdTime: CROWD.time, cheer: CROWD.any });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float crowdTime, cheer;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float own = fract(sin(float(gl_InstanceID) * 12.9898) * 43758.5453);
        transformed.y += step(own * 0.99 + 0.01, cheer) * abs(sin(crowdTime * (6.0 + 2.5 * own) + own * 40.0)) * 0.22;`);
  };
  return material;
}

/** Roofing felt, 4 m of it: grit, seams and the odd patch. */
function feltTexture() {
  const [c, g] = canvas(256, 256);
  g.fillStyle = '#8b8780'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 9000; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.1)'; g.fillRect(Math.random() * 256, Math.random() * 256, 1.5, 1.5); }
  g.fillStyle = 'rgba(0,0,0,0.07)'; g.fillRect(150, 40, 70, 90);
  g.fillStyle = 'rgba(0,0,0,0.28)'; for (const at of [0, 128]) g.fillRect(0, at, 256, 3);
  return tex(c, true);
}

/** Many boxes as one: the sides of each (windows of a fixed size), or their tops. */
function boxes(list, tops) {
  const pos = [], nor = [], uv = [];
  for (const [x, z, w, d, top] of list) {
    const h = top - STREET, geo = new THREE.BoxGeometry(w, h, d).toNonIndexed(), { position, normal, uv: at } = geo.attributes;
    for (let i = 0; i < position.count; i++) {
      const face = Math.floor(i / 6); // +x -x +y -y +z -z
      if (tops ? face !== 2 : face === 2 || face === 3) continue;
      pos.push(position.getX(i) + x, position.getY(i) + STREET + h / 2, position.getZ(i) + z);
      nor.push(normal.getX(i), normal.getY(i), normal.getZ(i));
      uv.push(at.getX(i) * Math.round((face < 2 ? d : w) / 2.2) / 12, at.getY(i) * Math.round(h / 3.1) / 8);
    }
    geo.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return out;
}

export function buildCage(scene, glowTex) {
  const before = scene.children.length;
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const add = (geo, mat, x, y, z, shadow = false) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = shadow;
    scene.add(m);
    return m;
  };

  // Court, and the roof around it: with a hole where the court is, so the two never fight
  const floor = std({ map: courtTexture(), roughnessMap: dullness(), roughness: 1 });
  floor.onBeforeCompile = (shader) => {
    drawLines(shader, (HALF_L + MARGIN) * 2, (HALF_W + MARGIN) * 2, { half: 0.04, colour: [0.9, 0.88, 0.81], full: false });
    lightGround(shader, (HALF_L + MARGIN) * 2, (HALF_W + MARGIN) * 2, '0.0', 0.3); // rain and snow, under the lines
  };
  const court = add(new THREE.PlaneGeometry((HALF_L + MARGIN) * 2, (HALF_W + MARGIN) * 2), floor, 0, 0, 0);
  court.rotation.x = -Math.PI / 2; court.receiveShadow = true;
  const square = (Shape, x, z) => new Shape([[-x, -z], [x, -z], [x, z], [-x, z]].map(([u, v]) => new THREE.Vector2(u, v)));
  const outline = square(THREE.Shape, ROOF.x, ROOF.z);
  outline.holes.push(square(THREE.Path, HALF_L + MARGIN, HALF_W + MARGIN));
  const felt = feltTexture(); felt.repeat.set(1 / 4, 1 / 4); // the shape's own metres
  const deck = add(new THREE.ShapeGeometry(outline), std({ map: felt, roughness: 1 }), 0, 0, 0);
  deck.rotation.x = -Math.PI / 2; deck.receiveShadow = true;
  const street = add(new THREE.PlaneGeometry(1000, 1000), std({ map: streetTexture(), color: '#777570', roughness: 1 }), 0, STREET, 0);
  { const { map } = street.material; map.repeat.set(1000 / 47, 1000 / 41); map.offset.set(0.5 - (500 / 47) % 1, 0.5 - (500 / 41) % 1); } // a house in the middle of each, see TOWERS
  street.rotation.x = -Math.PI / 2;

  // Fence: posts, rails, mesh and a low painted wall
  const steel = std({ color: '#4c5257', roughness: 0.45, metalness: 0.5 });
  const wire = std({ color: '#c9ced2', alphaMap: meshTexture(), transparent: true, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false, roughness: 0.5, metalness: 0.3 });
  const post = new THREE.CylinderGeometry(0.05, 0.05, CAGE_H, 8);
  const WALL_H = 0.9;
  const walls = [['THE CAGE', '#191919', '#D97757'], ['FG 19', '#D97757', '#FAF9F5'], ['FIVE A SIDE', '#6A9BCC', '#FAF9F5'], ['NO TIME WASTING', '#FAF9F5', '#191919'], ['PLAY FAIR', '#788C5D', '#FAF9F5']]
    .map(([t, bg, fg]) => std({ map: wallTexture(t, bg, fg), roughness: 0.7 }));
  let wi = 0;
  const T = 0.09; // the mesh stands just outside the line
  /** A stretch of fence along x or z, from a to b, between two heights. */
  const fence = (alongX, at, a, b, y0, y1) => {
    const len = b - a, mid = (a + b) / 2;
    const geo = new THREE.PlaneGeometry(len, y1 - y0), { uv } = geo.attributes;
    for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) * len / 0.3, uv.getY(i) * (y1 - y0) / 0.3);
    const net = add(geo, wire, alongX ? mid : at, (y0 + y1) / 2, alongX ? at : mid);
    if (!alongX) net.rotation.y = Math.PI / 2;
    for (const y of [y0, y1]) {
      const rail = add(new THREE.CylinderGeometry(0.035, 0.035, len, 6), steel, alongX ? mid : at, y, alongX ? at : mid);
      if (alongX) rail.rotation.z = Math.PI / 2; else rail.rotation.x = Math.PI / 2;
    }
  };
  const board = (alongX, at, a, b) => {
    const n = Math.max(1, Math.round((b - a) / 8)), len = (b - a) / n;
    for (let i = 0; i < n; i++) {
      const w = add(new THREE.BoxGeometry(len - 0.03, WALL_H, 0.08), walls[wi++ % walls.length], alongX ? a + len * (i + 0.5) : at, WALL_H / 2, alongX ? at : a + len * (i + 0.5), true);
      if (!alongX) w.rotation.y = at > 0 ? -Math.PI / 2 : Math.PI / 2;
      else if (at > 0) w.rotation.y = Math.PI;
    }
  };
  for (const s of [-1, 1]) {
    const z = s * (HALF_W + T), x = s * (HALF_L + T), g = GOAL_W / 2 + 0.08;
    board(true, z, -HALF_L, HALF_L); fence(true, z, -HALF_L, HALF_L, WALL_H, CAGE_H);
    for (const [a, b] of [[-HALF_W, -g], [g, HALF_W]]) { board(false, x, a, b); fence(false, x, a, b, WALL_H, CAGE_H); }
    fence(false, x, -g, g, GOAL_H + 0.08, CAGE_H);
    for (let px = -HALF_L; px <= HALF_L + 0.01; px += 4) add(post, steel, px, CAGE_H / 2, z + s * 0.06, true);
    for (let pz = -HALF_W; pz <= HALF_W + 0.01; pz += 4) if (Math.abs(pz) > g) add(post, steel, x + s * 0.06, CAGE_H / 2, pz, true);
  }
  // Roof net
  const pts = [];
  for (let x = -HALF_L; x <= HALF_L; x += 1) pts.push(x, CAGE_H, -HALF_W, x, CAGE_H, HALF_W);
  for (let z = -HALF_W; z <= HALF_W; z += 1) pts.push(-HALF_L, CAGE_H, z, HALF_L, CAGE_H, z);
  const rg = new THREE.BufferGeometry();
  rg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  scene.add(new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: '#d8dcdf', transparent: true, opacity: 0.22 })));

  // Lamps on the four corners and at halfway
  const lampMat = std({ color: '#fff6e0', emissive: '#ffe9bd' });
  const glows = [];
  const glowMat = new THREE.SpriteMaterial({ map: glowTex, color: '#ffe3ad', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false });
  for (const x of [-HALF_L - 1, 0, HALF_L + 1]) for (const s of [-1, 1]) {
    if (x === 0 && s > 0) continue; // would block the broadcast camera
    const z = s * (HALF_W + 1.2);
    add(new THREE.CylinderGeometry(0.07, 0.11, 8.5, 8), steel, x, 4.25, z, true);
    const arm = add(new THREE.BoxGeometry(0.1, 0.1, 1.6), steel, x, 8.45, z - s * 0.7);
    arm.rotation.x = s * 0.1;
    add(new THREE.BoxGeometry(1, 0.12, 0.5), lampMat, x, 8.45, z - s * 1.5);
    const glow = new THREE.Sprite(glowMat);
    glow.scale.set(5, 5, 1); glow.position.set(x, 8.35, z - s * 1.5);
    scene.add(glow); glows.push(glow);
  }

  // Little lamps on strings
  const strung = bulbs(HALF_L, HALF_W), dot = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 8, 6), lampMat, strung.length), at = new THREE.Matrix4();
  strung.forEach((p, i) => dot.setMatrixAt(i, at.makeTranslation(...p)));
  scene.add(dot);

  // The city: towers all around, ours among them
  const facades = FACADES.map((w) => { const [map, lit] = facadeTextures(w, 12, 8); return std({ map, emissiveMap: lit, emissive: '#ffffff', roughness: 0.95 }); });
  facades.forEach((f, i) => add(boxes([...TOWERS.filter((_, k) => k % facades.length === i), ...(i ? [] : [[0, 0, ROOF.x * 2, ROOF.z * 2, -0.02]])], false), f, 0, 0, 0));
  add(boxes(TOWERS, true), grain(std({ color: '#5a5854', roughness: 1 }), 5, { grit: 0.4 }), 0, 0, 0);
  const beacon = new THREE.SpriteMaterial({ map: glowTex, color: '#ff5a46', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false });
  for (const [x, z, , , top] of TOWERS) {
    if (top < 14) continue;
    add(new THREE.CylinderGeometry(0.1, 0.25, 9, 6), steel, x, top + 4.5, z);
    const red = new THREE.Sprite(beacon); red.scale.set(5, 5, 1); red.position.set(x, top + 9, z); scene.add(red);
  }

  // On the roof: a wall round the edge, the stairs, a water tower, air conditioning, plants
  const brick = grain(std({ color: '#a5583f', roughness: 0.95 }), 2, { grit: 0.2, brick: 0.7 }), stone = grain(std({ color: '#cfc8b8', roughness: 0.9 }), 2, { grit: 0.3 }), metal = grain(std({ color: '#b9bec2', roughness: 0.5, metalness: 0.4 }), 1.6, { grit: 0.15 }), dark = std({ color: '#2c2e31', roughness: 0.8 });
  const box = (w, h, d, mat, x, y, z) => { const m = add(new THREE.BoxGeometry(w, h, d), mat, x, y, z, true); m.receiveShadow = true; return m; };
  for (const s of [-1, 1]) {
    box(ROOF.x * 2, ROOF.wall, 0.35, brick, 0, ROOF.wall / 2, s * (ROOF.z - 0.18)); box(ROOF.x * 2 + 0.1, 0.1, 0.5, stone, 0, ROOF.wall + 0.05, s * (ROOF.z - 0.18));
    box(0.35, ROOF.wall, ROOF.z * 2 - 0.7, brick, s * (ROOF.x - 0.18), ROOF.wall / 2, 0); box(0.5, 0.1, ROOF.z * 2 - 0.8, stone, s * (ROOF.x - 0.18), ROOF.wall + 0.05, 0);
  }
  box(HUT.w, HUT.h, HUT.d, brick, HUT.x, HUT.h / 2, HUT.z); box(HUT.w + 0.4, 0.18, HUT.d + 0.4, stone, HUT.x, HUT.h + 0.09, HUT.z);
  box(1.1, 2.1, 0.08, dark, HUT.x + 1.2, 1.05, HUT.z + HUT.d / 2 + 0.02); box(0.7, 0.22, 0.16, lampMat, HUT.x + 1.2, 2.45, HUT.z + HUT.d / 2 + 0.06);
  add(new THREE.CylinderGeometry(0.03, 0.05, 4, 6), steel, HUT.x - 1.8, HUT.h + 2, HUT.z, true);
  const dish = add(new THREE.SphereGeometry(0.75, 18, 8, 0, Math.PI * 2, 0, 0.9), std({ color: '#dfe2e4', roughness: 0.5, side: THREE.DoubleSide }), HUT.x - 0.4, HUT.h + 1.1, HUT.z, true);
  dish.rotation.x = -2;
  const wood = grain(std({ color: '#7c5a3f', roughness: 0.95 }), 1.4, { grit: 0.25, ribs: 0.5 });
  for (const x of [-1, 1]) for (const z of [-1, 1]) add(new THREE.CylinderGeometry(0.09, 0.09, TANK.legs, 6), steel, TANK.x + x * 1.1, TANK.legs / 2, TANK.z + z * 1.1, true);
  add(new THREE.CylinderGeometry(TANK.r, TANK.r, TANK.h, 20), wood, TANK.x, TANK.legs + TANK.h / 2, TANK.z, true);
  for (const y of [0.3, 1.35, 2.4]) add(new THREE.CylinderGeometry(TANK.r + 0.03, TANK.r + 0.03, 0.08, 20, 1, true), steel, TANK.x, TANK.legs + y, TANK.z);
  add(new THREE.ConeGeometry(TANK.r + 0.2, 1.1, 20), dark, TANK.x, TANK.legs + TANK.h + 0.55, TANK.z, true);
  for (const [x, z] of FANS) {
    box(2.2, 1.2, 1.4, metal, x, 0.75, z);
    add(new THREE.CylinderGeometry(0.5, 0.5, 0.06, 20), dark, x, 1.38, z);
    box(1.9, 0.7, 0.04, dark, x, 0.75, z - Math.sign(z) * 0.71);
  }
  const leaves = std({ color: '#5f7d45', roughness: 1, flatShading: true });
  for (const [x, z] of PLANTERS) {
    const long = Math.abs(x) < 20; // along the wall behind it
    box(long ? 2.6 : 0.8, 0.55, long ? 0.8 : 2.6, wood, x, 0.28, z);
    for (const u of [-0.85, 0, 0.85]) add(new THREE.IcosahedronGeometry(0.5 + (u ? 0 : 0.14), 1), leaves, x + (long ? u : 0), 0.85, z + (long ? 0 : u), true);
  }

  // People watching through the fence
  const spots = [];
  for (let i = 0; i < 64; i++) {
    const side = i % 4, u = Math.random() * 2 - 1, off = 0.9 + Math.random() * 1.6;
    if (side < 2) spots.push([u * (HALF_L - 1), (side ? 1 : -1) * (HALF_W + off)]);
    else spots.push([(side === 2 ? 1 : -1) * (HALF_L + off + 1.4), u * (HALF_W - 1)]);
  }
  const shape = (geo, colors, y) => {
    const im = new THREE.InstancedMesh(geo, hopping(std({ roughness: 0.9 })), spots.length);
    const o = new THREE.Object3D();
    spots.forEach(([x, z], i) => {
      const k = 0.92 + ((i * 37) % 17) / 100;
      o.position.set(x, y * k, z); o.scale.setScalar(k); o.rotation.y = Math.atan2(-x, -z); o.updateMatrix();
      im.setMatrixAt(i, o.matrix); im.setColorAt(i, new THREE.Color(colors[Math.floor(Math.random() * colors.length)]));
    });
    im.castShadow = true;
    scene.add(im);
  };
  const torso = new THREE.CapsuleGeometry(0.2, 0.42, 4, 10); torso.scale(1.1, 1, 0.7);
  const legs = new THREE.CapsuleGeometry(0.14, 0.65, 4, 8); legs.scale(1.2, 1, 0.8);
  shape(legs, ['#2b3440', '#3d3d3a', '#5a4a3a', '#1f2a44'], 0.45);
  shape(torso, ['#D97757', '#6A9BCC', '#788C5D', '#E8E6DC', '#3d3d3a', '#b54a3a', '#e0b94f'], 1.15);
  shape(new THREE.SphereGeometry(0.12, 12, 10), ['#eebf9b', '#a16845', '#74462d', '#d59d75'], 1.66);

  for (const o of scene.children.slice(before)) { o.updateMatrix(); o.matrixAutoUpdate = false; } // nothing here ever moves

  return {
    /** k: 0 day to 1 night. */
    setEvening(k) {
      const on = ramp(0.45, 0.6, k), { snow, wet } = AIR, lies = (c, much) => c.lerp(white, snow.value * much).multiplyScalar(1 - 0.25 * wet.value);
      lampMat.emissiveIntensity = 3.5 * on;
      for (const g of glows) g.visible = on > 0.02;
      glowMat.opacity = on;
      beacon.opacity = through(k, 0.25, 0.6, 1);
      for (const f of facades) { f.emissiveIntensity = 0.8 * ramp(0.35, 0.65, k); tone(f.color, k, '#ffffff', '#b9a6a2', '#6d7486'); }
      lies(tone(street.material.color, k, '#8a8780', '#6a625f', '#3b3d44'), 0.4);
      lies(tone(deck.material.color, k, '#ffffff', '#d8ccc6', '#a9adb8'), 0);
      lies(tone(leaves.color, k, '#6d8f4e', '#56683f', '#33452c'), 0.5);
    },
  };
}
