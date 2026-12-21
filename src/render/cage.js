import * as THREE from 'three';
import { HALF_L, HALF_W, GOAL_W, GOAL_H, BOX_DEPTH, BOX_W, CIRCLE_R, PEN_SPOT, CAGE_H } from '../sim/constants.js';

// The cage: a small street court fenced in with mesh, in the middle of town.
const PPM = 40;
const MARGIN = 0.6;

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
  // Worn acrylic: speckle, scuffs and a few cracks
  for (let i = 0; i < 26000; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.07)'; g.fillRect(Math.random() * c.width, Math.random() * c.height, 2, 2); }
  for (let i = 0; i < 110; i++) {
    g.strokeStyle = `rgba(20,20,20,${0.04 + Math.random() * 0.08})`; g.lineWidth = 1 + Math.random() * 3;
    const x = Math.random() * c.width, y = Math.random() * c.height, a = Math.random() * 6.3, l = 20 + Math.random() * 60;
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l, y + Math.sin(a) * l, x + Math.cos(a + 0.5) * l * 1.6, y + Math.sin(a + 0.5) * l * 1.6); g.stroke();
  }
  g.strokeStyle = '#f4f1e8'; g.fillStyle = '#f4f1e8'; g.lineWidth = 0.08 * PPM;
  g.strokeRect(X(-HALF_L), Z(-HALF_W), HALF_L * 2 * PPM, HALF_W * 2 * PPM);
  g.beginPath(); g.moveTo(X(0), Z(-HALF_W)); g.lineTo(X(0), Z(HALF_W)); g.stroke();
  g.beginPath(); g.arc(X(0), Z(0), CIRCLE_R * PPM, 0, Math.PI * 2); g.stroke();
  for (const s of [-1, 1]) {
    g.strokeRect(X(s < 0 ? -HALF_L : HALF_L - BOX_DEPTH), Z(-BOX_W / 2), BOX_DEPTH * PPM, BOX_W * PPM);
    g.beginPath(); g.arc(X(s * (HALF_L - PEN_SPOT)), Z(0), 0.12 * PPM, 0, Math.PI * 2); g.fill();
  }
  g.beginPath(); g.arc(X(0), Z(0), 0.14 * PPM, 0, Math.PI * 2); g.fill();
  return tex(c);
}

function meshTexture() {
  const [c, g] = canvas(128, 128);
  g.strokeStyle = '#c9ced2'; g.lineWidth = 7;
  for (const [a, b] of [[0, 128], [128, 0]]) for (const o of [-128, 0, 128]) { g.beginPath(); g.moveTo(o, a); g.lineTo(o + 128, b); g.stroke(); }
  return tex(c, true);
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
  const [c, g] = canvas(cols * 32, rows * 40), [e, l] = canvas(cols * 32, rows * 40);
  g.fillStyle = wall; g.fillRect(0, 0, c.width, c.height);
  l.fillStyle = '#000'; l.fillRect(0, 0, e.width, e.height);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(x * 32 + 6, y * 40 + 8, 20, 25);
      g.fillStyle = Math.random() < 0.5 ? '#46586a' : '#5a6e80'; g.fillRect(x * 32 + 8, y * 40 + 10, 16, 21);
      if (Math.random() < 0.4) { l.fillStyle = ['#ffd38a', '#ffe7b8', '#f2b56b', '#cfe0ff'][Math.floor(Math.random() * 4)]; l.fillRect(x * 32 + 8, y * 40 + 10, 16, 21); }
    }
    g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(0, y * 40 + 38, c.width, 2);
  }
  return [tex(c), tex(e)];
}

export function buildCage(scene, glowTex) {
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const add = (geo, mat, x, y, z, shadow = false) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = shadow;
    scene.add(m);
    return m;
  };

  // Court and the street around it
  const court = add(new THREE.PlaneGeometry((HALF_L + MARGIN) * 2, (HALF_W + MARGIN) * 2), std({ map: courtTexture(), roughness: 0.8 }), 0, 0, 0);
  court.rotation.x = -Math.PI / 2; court.receiveShadow = true;
  const street = add(new THREE.PlaneGeometry(400, 400), std({ color: '#777570', roughness: 1 }), 0, -0.03, 0);
  street.rotation.x = -Math.PI / 2; street.receiveShadow = true;
  street.material.depthWrite = false; street.renderOrder = -1; // under the court, never through it

  // Fence: posts, rails, mesh and a low painted wall
  const steel = std({ color: '#4c5257', roughness: 0.45, metalness: 0.5 });
  const mesh = meshTexture();
  const post = new THREE.CylinderGeometry(0.05, 0.05, CAGE_H, 8);
  const WALL_H = 0.9;
  const walls = [['THE CAGE', '#191919', '#D97757'], ['FG 19', '#D97757', '#FAF9F5'], ['FIVE A SIDE', '#6A9BCC', '#FAF9F5'], ['NO TIME WASTING', '#FAF9F5', '#191919'], ['PLAY FAIR', '#788C5D', '#FAF9F5']]
    .map(([t, bg, fg]) => std({ map: wallTexture(t, bg, fg), roughness: 0.7 }));
  let wi = 0;
  const T = 0.09; // the mesh stands just outside the line
  /** A stretch of fence along x or z, from a to b, between two heights. */
  const fence = (alongX, at, a, b, y0, y1) => {
    const len = b - a, mid = (a + b) / 2;
    const m = mesh.clone(); m.repeat.set(len / 0.3, (y1 - y0) / 0.3); m.needsUpdate = true;
    const net = add(new THREE.PlaneGeometry(len, y1 - y0), std({ map: m, transparent: true, side: THREE.DoubleSide, depthWrite: false, roughness: 0.5, metalness: 0.3 }), alongX ? mid : at, (y0 + y1) / 2, alongX ? at : mid);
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

  // The neighbourhood: blocks of flats around a square, with trees
  const facades = ['#b5684f', '#cbb89a', '#8f9aa3', '#d9d2c0', '#a5583f', '#7f8b78'].map((w) => { const [map, lit] = facadeTextures(w, 12, 8); return std({ map, emissiveMap: lit, emissive: '#ffffff', roughness: 0.95 }); });
  const roof = std({ color: '#5a5854', roughness: 1 });
  let bi = 0;
  const block = (x, z, w, d, h) => {
    const f = facades[bi++ % facades.length];
    add(new THREE.BoxGeometry(w, h, d), [f, f, roof, roof, f, f], x, h / 2, z);
  };
  const heights = [16, 22, 13, 27, 18, 24, 15, 20];
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) block(-55 + i * 22, s * 40, 20, 16, heights[(i * 3 + (s > 0 ? 2 : 0)) % 8]);
  for (let i = 0; i < 3; i++) for (const s of [-1, 1]) block(s * 52, -21 + i * 21, 16, 19, heights[(i * 2 + (s > 0 ? 5 : 1)) % 8]);
  const trunk = std({ color: '#5b4331', roughness: 1 }), leaves = std({ color: '#5f7d45', roughness: 1, flatShading: true });
  for (const [x, z] of [[-28, -21], [-14, -23], [6, -22], [22, -23], [30, -18], [-30, 19], [-10, 23], [12, 22], [27, 21]]) {
    const k = 0.85 + Math.random() * 0.5;
    add(new THREE.CylinderGeometry(0.15 * k, 0.24 * k, 3 * k, 7), trunk, x, 1.5 * k, z, true);
    for (const [dx, dy, dz, r] of [[0, 4, 0, 1.6], [0.9, 3.4, 0.4, 1.1], [-0.8, 3.6, -0.5, 1.2]]) add(new THREE.IcosahedronGeometry(r * k, 1), leaves, x + dx * k, dy * k, z + dz * k, true);
  }

  // People watching through the fence
  const spots = [];
  for (let i = 0; i < 64; i++) {
    const side = i % 4, u = Math.random() * 2 - 1, off = 0.9 + Math.random() * 1.6;
    if (side < 2) spots.push([u * (HALF_L - 1), (side ? 1 : -1) * (HALF_W + off)]);
    else spots.push([(side === 2 ? 1 : -1) * (HALF_L + off + 1.4), u * (HALF_W - 1)]);
  }
  const shape = (geo, colors, y) => {
    const im = new THREE.InstancedMesh(geo, std({ roughness: 0.9 }), spots.length);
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

  return {
    setDay(day) {
      lampMat.emissiveIntensity = day ? 0 : 3.5;
      for (const g of glows) g.visible = !day;
      for (const f of facades) { f.emissiveIntensity = day ? 0 : 0.8; f.color.set(day ? '#ffffff' : '#6d7486'); }
      street.material.color.set(day ? '#8a8780' : '#3b3d44');
      leaves.color.set(day ? '#6d8f4e' : '#33452c');
    },
  };
}
