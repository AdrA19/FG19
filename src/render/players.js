import * as THREE from 'three';
import { ROLE } from '../sim/player.js';

import { HAIR as HAIR_STYLES, HEAD_TOP, HEAD_BOTTOM, BUN, BONES, UPPER, LOWER, UPPER_SLOTS, LOWER_SLOTS } from './body.js';
import { blockBody, blockMaterial } from './blocks.js';
import { Animator } from './animate.js';

const SKINS = ['#eebf9b', '#d59d75', '#a16845', '#74462d', '#e3b08d', '#573625', '#bf835b'];
const HAIR = ['#1b130d', '#3b2414', '#5f4024', '#b98f4f', '#111111', '#6d3518', '#2a2a2a'];
const DARK_SKINS = ['#a16845', '#74462d', '#573625'], DARK_HAIR = ['#1b130d', '#111111', '#2a1a12'];
const BOOTS = ['#141414', '#f4f4f4', '#ff4f1f', '#18c3ff', '#d8ff2e', '#ff2e8a'];
const EYES = ['#4a2f1b', '#5b3a20', '#39566b', '#4b5f3a', '#2d1c12'];

// ------------------------------------------------------------ textures
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function colorTexture(c) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// Cloth folds, shared by every kit as a bump map. Half floats: 8 bits would
// show up as contour lines on the shirts.
let folds = null;
function foldsTexture() {
  if (folds) return folds;
  const N = 128, T = Math.PI * 2, data = new Uint16Array(N * N);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const u = x / N, v = y / N;
      const bend = 0.6 * Math.sin(T * (u + v * 0.7)) + 0.35 * Math.sin(T * (2 * u - v * 1.6));
      const h = 0.5 * Math.sin(T * (3 * u + bend + v * 1.2)) * Math.sin(T * (v * 1.5 + u)) + 0.3 * Math.sin(T * (5 * u - v * 2.5 + bend * 1.3)) + 0.25 * Math.sin(T * (v * 4 + 2 * u + bend));
      data[y * N + x] = THREE.DataUtils.toHalfFloat(0.5 + h * 0.4);
    }
  }
  folds = new THREE.DataTexture(data, N, N, THREE.RedFormat, THREE.HalfFloatType);
  folds.wrapS = THREE.RepeatWrapping;
  folds.magFilter = THREE.LinearFilter;
  folds.minFilter = THREE.LinearMipmapLinearFilter;
  folds.generateMipmaps = true;
  folds.needsUpdate = true;
  return folds;
}

// Strands, shared by every head of hair and tinted by its colour.
let strands = null;
function strandTexture() {
  if (strands) return strands;
  const [c, g] = canvas(512, 128);
  g.fillStyle = '#c4c4c4'; g.fillRect(0, 0, 512, 128);
  for (let i = 0; i < 700; i++) {
    const x = Math.random() * 512, l = 215 * Math.random() + 40 | 0;
    g.strokeStyle = `rgba(${l},${l},${l},0.45)`; g.lineWidth = 0.6 + Math.random() * 1.6;
    g.beginPath(); g.moveTo(x, 0); g.quadraticCurveTo(x + 8, 64, x + (Math.random() - 0.5) * 24, 128); g.stroke();
  }
  return (strands = colorTexture(c));
}

// u = 0.25 is the chest, 0.75 the back, 0 / 0.5 the sides.
function shirtTexture(club, base, number, name, isGK) {
  const S = 512;
  const [c, g] = canvas(S, S);
  const trim = isGK ? '#191919' : club.trim;
  g.fillStyle = base; g.fillRect(0, 0, S, S);
  if (!isGK) {
    g.fillStyle = trim;
    g.globalAlpha = 0.9;
    if (club.pattern === 'stripes') for (let i = 0; i < 12; i += 2) g.fillRect((i + 0.5) * S / 12, 0, S / 12, S);
    else if (club.pattern === 'hoops') for (let i = 1; i < 6; i += 2) g.fillRect(0, S * (0.12 + i * 0.15), S, S * 0.085);
    else if (club.pattern === 'sash') {
      for (const x of [0, S / 2]) { g.beginPath(); g.moveTo(x + 40, S * 0.12); g.lineTo(x + 100, S * 0.12); g.lineTo(x + 235, S); g.lineTo(x + 165, S); g.fill(); }
    } else if (club.pattern === 'half') { g.fillRect(S * 0.25, 0, S * 0.5, S); }
    g.globalAlpha = 1;
  }
  for (let y = 0; y < S; y += 4) { g.fillStyle = 'rgba(255,255,255,0.03)'; g.fillRect(0, y, S, 1); } // knit
  g.fillStyle = trim;
  for (const x of [0, S / 2, S]) g.fillRect(x - 6, S * 0.2, 12, S); // side piping
  g.fillRect(0, S - 9, S, 9); // hem
  // Print on a plain patch when the pattern would swallow it.
  const busy = !isGK && club.pattern && club.pattern !== 'plain';
  const ink = busy ? '#FAF9F5' : trim;
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  const print = (text, font, x, y, w) => {
    g.font = font;
    if (busy) { g.lineWidth = w; g.strokeStyle = '#191919'; g.strokeText(text, x, y); }
    g.fillStyle = ink; g.fillText(text, x, y);
  };
  print(String(number), 'bold 40px Arial, sans-serif', 150, 165, 7);
  print(name.split(' ').pop().toUpperCase(), 'bold 30px Arial, sans-serif', 384, 150, 7);
  print(String(number), 'bold 150px Arial, sans-serif', 384, 262, 14);
  // Crest
  g.lineWidth = 6; g.strokeStyle = '#191919'; g.fillStyle = ink; g.beginPath(); g.moveTo(92, 146); g.lineTo(118, 146); g.lineTo(118, 168); g.quadraticCurveTo(116, 184, 105, 190); g.quadraticCurveTo(94, 184, 92, 168); g.closePath(); if (busy) g.stroke(); g.fill();
  g.fillStyle = base; g.beginPath(); g.arc(105, 163, 7, 0, Math.PI * 2); g.fill();
  return colorTexture(c);
}

function shortsTexture(base, trim) {
  const [c, g] = canvas(128, 128);
  g.fillStyle = base; g.fillRect(0, 0, 128, 128);
  g.fillStyle = trim;
  for (const x of [0, 64, 128]) g.fillRect(x - 4, 0, 8, 128);
  g.fillRect(0, 122, 128, 6);
  return colorTexture(c);
}

// The face is painted onto the head: eyes, brows, lips, stubble, blush.
function faceTexture(skin, hair, eye, beard) {
  const W = 1024, H = 512;
  const [c, g] = canvas(W, H);
  const Y = (y) => ((HEAD_TOP - y) / (HEAD_TOP - HEAD_BOTTOM)) * H;
  const cx = W * 0.25;
  g.fillStyle = skin; g.fillRect(0, 0, W, H);
  const soft = (x, y, rx, ry, color, a) => {
    g.save(); g.translate(x, y); g.scale(rx, ry);
    const r = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    r.addColorStop(0, color); r.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalAlpha = a; g.fillStyle = r; g.beginPath(); g.arc(0, 0, 1, 0, Math.PI * 2); g.fill();
    g.restore();
  };
  for (const s of [-1, 1]) {
    soft(cx + s * 72, Y(0.02), 62, 38, '#3a1a10', 0.3); // eye socket
    soft(cx + s * 100, Y(-0.035), 60, 46, '#c2452d', 0.14); // cheek
  }
  soft(cx, Y(-0.088), 60, 20, '#3a1a10', 0.22); // under the lip
  if (beard) {
    g.save(); g.filter = 'blur(9px)'; g.globalAlpha = beard;
    g.strokeStyle = hair; g.lineWidth = 46; g.lineCap = 'round';
    g.beginPath(); g.moveTo(cx - 205, Y(-0.02)); g.quadraticCurveTo(cx - 160, Y(-0.095), cx, Y(-0.104)); g.quadraticCurveTo(cx + 160, Y(-0.095), cx + 205, Y(-0.02)); g.stroke();
    g.lineWidth = 15; g.beginPath(); g.moveTo(cx - 52, Y(-0.064)); g.quadraticCurveTo(cx, Y(-0.047), cx + 52, Y(-0.064)); g.stroke();
    g.restore();
  }
  for (const s of [-1, 1]) {
    const x = cx + s * 70, y = Y(0.016);
    g.fillStyle = '#e4ddd5'; g.beginPath(); g.ellipse(x, y, 26, 11.5, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = eye; g.beginPath(); g.arc(x, y, 11.5, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#0d0a08'; g.beginPath(); g.arc(x, y, 5.5, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(x + 4, y - 4, 2.6, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(25,12,8,0.85)'; g.lineWidth = 5; g.beginPath(); g.ellipse(x, y + 1, 29, 14, 0, Math.PI * 1.06, Math.PI * 1.94); g.stroke(); // lid
    g.strokeStyle = hair; g.lineWidth = 11; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x - s * 30, y - 27); g.quadraticCurveTo(x + s * 6, y - 40, x + s * 38, y - 25); g.stroke(); // brow
  }
  g.fillStyle = 'rgba(140,50,42,0.62)';
  g.beginPath(); g.moveTo(cx - 44, Y(-0.069)); g.quadraticCurveTo(cx - 14, Y(-0.06), cx, Y(-0.0635)); g.quadraticCurveTo(cx + 14, Y(-0.06), cx + 44, Y(-0.069)); g.quadraticCurveTo(cx, Y(-0.084), cx - 44, Y(-0.069)); g.fill();
  g.strokeStyle = 'rgba(50,14,12,0.7)'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(cx - 44, Y(-0.069)); g.quadraticCurveTo(cx, Y(-0.072), cx + 44, Y(-0.069)); g.stroke();
  return colorTexture(c);
}

function labelTexture(n, color, highlight) {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  g.beginPath(); g.arc(32, 32, 26, 0, Math.PI * 2);
  g.fillStyle = color; g.fill();
  g.lineWidth = 5; g.strokeStyle = highlight ? '#D97757' : 'rgba(250,249,245,0.95)'; g.lineWidth = highlight ? 8 : 5; g.stroke();
  g.fillStyle = '#fff';
  g.font = 'bold 28px Arial, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(String(n), 32, 34);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ------------------------------------------------------------ view
/** Materials for every part of a detailed player. */
function kit({ player, club, isGK, seed, pick, shirtColor, shortsColor, socksColor, skinColor, hairColor }) {
  const mat = (color, rough = 0.75, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, ...extra });
  const cloth = { roughness: 0.78, bumpMap: foldsTexture(), bumpScale: 6 };
  const skin = mat(skinColor, 0.55);
  const face = new THREE.MeshStandardMaterial({ map: faceTexture(skinColor, hairColor, pick(EYES, 4.3), [0, 0.5, 0, 0.85, 0.3][Math.floor(seed * 6.1) % 5]), roughness: 0.55 });
  const hair = mat(hairColor, 0.72, { map: strandTexture() });
  const shirt = new THREE.MeshStandardMaterial({ map: shirtTexture(club, shirtColor, player.number, player.name, isGK), side: THREE.DoubleSide, ...cloth });
  const plainShirt = mat(shirtColor, 0.78, { ...cloth, side: THREE.DoubleSide });
  const trim = mat(isGK ? '#191919' : club.trim, 0.8, { side: THREE.DoubleSide });
  const shorts = new THREE.MeshStandardMaterial({ map: shortsTexture(shortsColor, isGK ? shirtColor : shortsColor === club.trim ? club.shirt : club.trim), side: THREE.DoubleSide, ...cloth });
  const plainShorts = mat(shortsColor, 0.78, cloth);
  const socks = mat(socksColor, 0.85);
  const sockTrim = mat(isGK ? shirtColor : socksColor === club.trim ? club.shirt : club.trim, 0.85);
  const boots = mat(pick(BOOTS, 3.7), 0.32, { metalness: 0.05 });
  const dark = mat('#1b1b1b', 0.5);
  const glove = mat('#e9ff3b', 0.6);

  return {
    shirt, sleeve: plainShirt, cuff: isGK ? plainShirt : trim, trim, arm: isGK ? plainShirt : skin, hand: isGK ? glove : skin, skin, face, hair,
    shorts, pelvis: plainShorts, socks, sockTop: sockTrim, boots, sole: dark,
  };
}

export class PlayerView {
  /** blocks: the boxy ultra low model. */
  constructor(player, club, scene, blocks = false) {
    this.p = player;
    const isGK = player.role === ROLE.GK;
    const seed = Math.abs(Math.sin(player.team * 31.7 + player.index * 7.31) * 1000);
    const pick = (arr, k) => arr[Math.floor(seed * k) % arr.length];
    const shirtColor = isGK ? club.gk : club.shirt;
    const shortsColor = isGK ? '#1d1d1d' : club.shorts;
    const socksColor = isGK ? '#1d1d1d' : club.socks;
    const skinColor = pick(SKINS, 1.3);
    const hairColor = pick(DARK_SKINS.includes(skinColor) ? DARK_HAIR : HAIR, 2.1);
    const look = { player, club, isGK, seed, pick, shirtColor, shortsColor, socksColor, skinColor, hairColor };

    // Skeleton, posed by the animator. `body` leans, falls and dives as a whole.
    const root = new THREE.Group();
    const body = new THREE.Bone();
    root.add(body);
    const bones = {};
    for (const [name, [parent, x, y, z]] of Object.entries(BONES)) {
      const b = bones[name] = new THREE.Bone();
      b.position.set(x, y, z);
      (parent ? bones[parent] : body).add(b);
    }
    this.root = root; this.body = body; this.bones = bones;
    root.updateMatrixWorld(true);
    const skeleton = new THREE.Skeleton(Object.values(bones));
    const skinnedMesh = (geo, material) => {
      const m = new THREE.SkinnedMesh(geo, material);
      m.castShadow = m.receiveShadow = !blocks;
      m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 2); // roomy enough for dives
      root.add(m);
      m.bind(skeleton, new THREE.Matrix4());
      return m;
    };
    // `upper` and `hair` are hidden in first person.
    if (blocks) {
      const trim = isGK ? '#191919' : club.trim;
      const geo = blockBody({
        shirt: shirtColor, trim, skin: skinColor, hair: hairColor, dark: '#191919', arm: isGK ? shirtColor : skinColor,
        hand: isGK ? '#e9ff3b' : skinColor, shorts: shortsColor, socks: socksColor, boots: pick(BOOTS, 3.7),
      });
      this.lower = skinnedMesh(geo.lower, blockMaterial);
      this.upper = skinnedMesh(geo.upper, blockMaterial);
      this.hair = new THREE.Group();
    } else {
      const slots = kit(look);
      this.lower = skinnedMesh(LOWER, LOWER_SLOTS.map((n) => slots[n]));
      this.upper = skinnedMesh(UPPER, UPPER_SLOTS.map((n) => slots[n]));
      const style = HAIR_STYLES[Math.floor(seed * 5.3) % HAIR_STYLES.length];
      this.hair = new THREE.Mesh(style.geo, slots.hair);
      this.hair.castShadow = this.hair.receiveShadow = true;
      if (style.bun) { const bun = new THREE.Mesh(BUN, slots.hair); bun.position.set(-0.14, 0.035, 0); this.hair.add(bun); }
    }
    bones.head.add(this.hair);
    if (isGK) for (const i of [0, 1]) bones[`hand${i}`].scale.set(1.35, 1.25, 1.9);
    // Small differences in build.
    const size = isGK ? 1.04 : 0.965 + (seed * 3.1 % 1) * 0.07;
    root.scale.set(size * (0.98 + (seed * 1.7 % 1) * 0.05), size, size * (0.97 + (seed * 2.3 % 1) * 0.07));
    this.animator = new Animator(player);
    this.last = null;

    // Floating number label
    this.labelColor = shirtColor;
    this.labelMat = new THREE.SpriteMaterial({ map: labelTexture(player.number, shirtColor, false), depthTest: false, transparent: true });
    this.label = new THREE.Sprite(this.labelMat);
    this.label.position.y = 2.25;
    this.label.renderOrder = 5;
    root.add(this.label);
    this.labelHighlighted = false;

    scene.add(root);
  }

  setFirstPerson(on) { this.upper.visible = this.hair.visible = !on; }

  setHighlight(on) {
    if (on === this.labelHighlighted) return;
    this.labelHighlighted = on;
    this.labelMat.map.dispose();
    this.labelMat.map = labelTexture(this.p.number, this.labelColor, on);
    this.labelMat.needsUpdate = true;
  }

  /** charge: 0..1 while this player winds up a kick. */
  update(cam, showLabel, ball, time, charge = 0) {
    const p = this.p;
    const r = this.root;
    r.position.set(p.pos.x, p.pos.y, p.pos.z);
    r.rotation.y = -p.yaw;
    const dt = this.last === null ? 0 : Math.min(0.1, Math.max(0, time - this.last));
    this.last = time;
    const q = this.animator.update(dt, time, ball, charge);
    const B = this.bones;
    this.body.position.set(q.bx, q.by, 0);
    this.body.rotation.set(q.brx, 0, q.brz);
    B.hips.rotation.set(q.px, q.py, q.pz);
    B.waist.rotation.set(q.sx, q.sy, q.sz);
    B.chest.rotation.set(q.cx, q.cy, q.cz);
    for (const i of [0, 1]) {
      const side = i ? 1 : -1;
      B[`leg${i}`].rotation.set(q[`l${i}a`], q[`l${i}w`], q[`l${i}h`]);
      B[`knee${i}`].rotation.z = q[`l${i}k`];
      B[`foot${i}`].rotation.z = q[`l${i}f`];
      B[`toe${i}`].rotation.z = q[`l${i}t`];
      B[`arm${i}`].rotation.set(-side * q[`a${i}o`], q[`a${i}w`], q[`a${i}s`]);
      B[`elbow${i}`].rotation.z = q[`a${i}e`];
      B[`hand${i}`].rotation.z = 0.12;
    }

    // Head and neck track the ball.
    if (ball && this.upper.visible) {
      const dx = ball.x - p.pos.x, dz = ball.z - p.pos.z;
      let rel = Math.atan2(dz, dx) - p.yaw;
      rel -= Math.round(rel / (Math.PI * 2)) * Math.PI * 2;
      const k = 1 - Math.exp(-9 * dt);
      // Not everyone stares at it: some look where they are going and glance back.
      const see = p.watch || p.isHuman || Math.hypot(dx, dz) < 5 || (time * 0.55 + p.index * 0.37) % 1 < 0.3 ? 1 : 0;
      const yaw = Math.max(-1.25, Math.min(1.25, rel)) * see + q.py + q.sy + q.cy;
      const pitch = Math.max(-0.6, Math.min(0.5, Math.atan2(ball.y - 1.7, Math.hypot(dx, dz)))) * see - (q.pz + q.sz + q.cz) * 0.8;
      this.lookYaw = (this.lookYaw || 0) + (yaw - (this.lookYaw || 0)) * k;
      this.lookPitch = (this.lookPitch || 0) + (pitch - (this.lookPitch || 0)) * k;
      B.neck.rotation.set(0, -this.lookYaw * 0.4, this.lookPitch * 0.4);
      B.head.rotation.set(0, -this.lookYaw * 0.6, this.lookPitch * 0.6);
    }

    this.label.visible = showLabel;
    if (showLabel && cam) {
      const d = cam.position.distanceTo(r.position);
      const s = Math.min(1.6, Math.max(0.35, d * 0.022));
      this.label.scale.set(s, s, 1);
      this.label.position.y = 2.1 + s * 0.3;
    }
  }
}
