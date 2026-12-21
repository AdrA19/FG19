import * as THREE from 'three';
import { ROLE } from '../sim/player.js';

import { GEO, HAIR as HAIR_STYLES, HEAD_TOP, HEAD_BOTTOM } from './body.js';

const SKINS = ['#eebf9b', '#d59d75', '#a16845', '#74462d', '#e3b08d', '#573625', '#bf835b'];
const HAIR = ['#1b130d', '#3b2414', '#5f4024', '#b98f4f', '#111111', '#6d3518', '#2a2a2a'];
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

// Cloth folds, shared by every kit as a bump map.
let folds = null;
function foldsTexture() {
  if (folds) return folds;
  const [c, g] = canvas(256, 256);
  g.fillStyle = '#808080'; g.fillRect(0, 0, 256, 256);
  g.filter = 'blur(5px)';
  for (let i = 0; i < 46; i++) {
    const x = Math.random() * 256, y = Math.random() * 256, l = 30 + Math.random() * 60;
    g.strokeStyle = i % 2 ? 'rgba(255,255,255,0.5)' : 'rgba(0,0,0,0.5)';
    g.lineWidth = 4 + Math.random() * 8;
    for (const ox of [-256, 0, 256]) { // tile sideways
      g.beginPath(); g.moveTo(x + ox, y); g.quadraticCurveTo(x + ox + 20, y + l * 0.4, x + ox + (i % 3 - 1) * 26, y + l); g.stroke();
    }
  }
  folds = new THREE.CanvasTexture(c);
  folds.wrapS = THREE.RepeatWrapping;
  return folds;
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
    g.fillStyle = '#f3efe9'; g.beginPath(); g.ellipse(x, y, 27, 12.5, 0, 0, Math.PI * 2); g.fill();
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
export class PlayerView {
  constructor(player, club, scene) {
    this.p = player;
    const isGK = player.role === ROLE.GK;
    const seed = Math.abs(Math.sin(player.team * 31.7 + player.index * 7.31) * 1000);
    const pick = (arr, k) => arr[Math.floor(seed * k) % arr.length];
    const shirtColor = isGK ? club.gk : club.shirt;
    const shortsColor = isGK ? '#1d1d1d' : club.shorts;
    const socksColor = isGK ? '#1d1d1d' : club.socks;
    const mat = (color, rough = 0.75, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, ...extra });
    const cloth = { roughness: 0.78, bumpMap: foldsTexture(), bumpScale: 0.5 };
    const skinColor = pick(SKINS, 1.3), hairColor = pick(HAIR, 2.1);
    const skin = mat(skinColor, 0.55);
    const face = new THREE.MeshStandardMaterial({ map: faceTexture(skinColor, hairColor, pick(EYES, 4.3), [0, 0.5, 0, 0.85, 0.3][Math.floor(seed * 6.1) % 5]), roughness: 0.55 });
    const hair = mat(hairColor, 0.85);
    const shirt = new THREE.MeshStandardMaterial({ map: shirtTexture(club, shirtColor, player.number, player.name, isGK), side: THREE.DoubleSide, ...cloth });
    const plainShirt = mat(shirtColor, 0.78, { ...cloth, side: THREE.DoubleSide });
    const trim = mat(isGK ? '#191919' : club.trim, 0.8);
    const shorts = new THREE.MeshStandardMaterial({ map: shortsTexture(shortsColor, isGK ? shirtColor : shortsColor === club.trim ? club.shirt : club.trim), side: THREE.DoubleSide, ...cloth });
    const plainShorts = mat(shortsColor, 0.78, cloth);
    const socks = mat(socksColor, 0.85);
    const sockTrim = mat(isGK ? shirtColor : socksColor === club.trim ? club.shirt : club.trim, 0.85);
    const boots = mat(pick(BOOTS, 3.7), 0.32, { metalness: 0.05 });
    const dark = mat('#1b1b1b', 0.5);
    const glove = mat('#e9ff3b', 0.6);

    const add = (parent, geo, material, x = 0, y = 0, z = 0, shadow = true) => {
      const m = new THREE.Mesh(geo, material);
      m.position.set(x, y, z);
      m.castShadow = shadow;
      m.receiveShadow = shadow;
      parent.add(m);
      return m;
    };

    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);
    this.root = root; this.body = body;

    // Hips (pelvis yaw sway) and legs
    const hips = new THREE.Group();
    hips.position.y = 0.95;
    body.add(hips);
    this.hips = hips;
    add(hips, GEO.pelvis, plainShorts);
    this.legs = [];
    for (const side of [-1, 1]) {
      const hip = new THREE.Group();
      hip.position.set(0, -0.06, side * 0.092);
      add(hip, GEO.shortLeg, shorts);
      add(hip, GEO.thigh, skin);
      const knee = new THREE.Group();
      knee.position.y = -0.44;
      add(knee, GEO.shin, socks);
      add(knee, GEO.sockTop, sockTrim, 0, 0, 0, false);
      const ankle = new THREE.Group();
      ankle.position.y = -0.41;
      add(ankle, GEO.boot, boots);
      add(ankle, GEO.sole, dark, 0, 0, 0, false);
      knee.add(ankle);
      hip.add(knee);
      hips.add(hip);
      this.legs.push({ hip, knee, ankle });
    }

    // Spine: torso, arms, head (hidden in first person)
    const spine = new THREE.Group();
    hips.add(spine);
    this.spine = spine;
    add(spine, GEO.torso, shirt);
    add(spine, GEO.collar, trim, 0, 0, 0, false);
    const neckG = new THREE.Group();
    neckG.position.y = 0.62;
    spine.add(neckG);
    add(neckG, GEO.neck, skin);
    const head = new THREE.Group();
    head.position.y = 0.17;
    neckG.add(head);
    this.head = head;
    add(head, GEO.head, face);
    add(head, GEO.nose, skin, 0.1, -0.012, 0, false);
    for (const s of [-1, 1]) add(head, GEO.ear, skin, -0.012, 0, s * 0.088, false);
    const style = HAIR_STYLES[Math.floor(seed * 5.3) % HAIR_STYLES.length];
    add(head, style.geo, hair);
    if (style.bun) add(head, GEO.bun, hair, -0.14, 0.035, 0);

    this.arms = [];
    for (const side of [-1, 1]) {
      const shoulder = new THREE.Group();
      shoulder.position.set(0, 0.53, side * 0.205);
      add(shoulder, GEO.sleeve, plainShirt);
      if (!isGK) add(shoulder, GEO.cuff, trim, 0, 0, 0, false);
      add(shoulder, GEO.upperArm, isGK ? plainShirt : skin);
      const elbow = new THREE.Group();
      elbow.position.y = -0.3;
      add(elbow, GEO.foreArm, isGK ? plainShirt : skin);
      const h = add(elbow, GEO.hand, isGK ? glove : skin, 0, -0.245, 0);
      if (isGK) h.scale.set(1.35, 1.25, 2);
      shoulder.add(elbow);
      spine.add(shoulder);
      this.arms.push({ shoulder, elbow, side });
    }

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

  setFirstPerson(on) { this.spine.visible = !on; }

  setHighlight(on) {
    if (on === this.labelHighlighted) return;
    this.labelHighlighted = on;
    this.labelMat.map.dispose();
    this.labelMat.map = labelTexture(this.p.number, this.labelColor, on);
    this.labelMat.needsUpdate = true;
  }

  update(cam, showLabel, ball, time) {
    const p = this.p;
    const r = this.root;
    r.position.set(p.pos.x, p.pos.y, p.pos.z);
    r.rotation.y = -p.yaw;
    const sp = Math.hypot(p.vel.x, p.vel.z);
    const run = Math.min(1, sp / 7.5);
    const ph = p.animPhase;
    const b = this.body;
    b.rotation.set(0, 0, 0);
    b.position.set(0, 0, 0);

    // ---- running cycle
    const swing = Math.sin(ph) * (0.12 + 0.88 * run);
    let l0 = swing, l1 = -swing;
    let k0 = -(0.15 + Math.max(0, -Math.cos(ph)) * (0.25 + 1.35 * run));
    let k1 = -(0.15 + Math.max(0, Math.cos(ph)) * (0.25 + 1.35 * run));
    let an0 = Math.max(0, Math.sin(ph)) * 0.4 * run, an1 = Math.max(0, -Math.sin(ph)) * 0.4 * run;
    let a0 = -swing * 0.85, a1 = swing * 0.85;
    let e0 = -(0.35 + run * 1.0), e1 = -(0.35 + run * 1.0);
    let armOut = 0.12;
    let lean = -run * 0.2;
    let crouch = 0;
    this.hips.rotation.y = Math.sin(ph) * 0.18 * run;
    this.spine.rotation.y = -Math.sin(ph) * 0.3 * run;
    this.spine.rotation.z = lean;
    b.position.y = Math.abs(Math.cos(ph)) * 0.06 * run - 0.03 * run;
    // idle breathing
    if (sp < 0.3) this.spine.rotation.z = Math.sin(time * 1.7 + p.index) * 0.02;

    if (p.kickAnim > 0) {
      const u = 1 - p.kickAnim;
      const kickRot = u < 0.35 ? -0.9 * (u / 0.35) : -0.9 + 2.3 * Math.min(1, (u - 0.35) / 0.3);
      const kneeRot = u < 0.35 ? -1.4 * (u / 0.35) : -1.4 * Math.max(0, 1 - (u - 0.35) / 0.25);
      if (p.kickSide > 0) { l1 = kickRot; k1 = kneeRot; l0 = -0.1; k0 = -0.3; an1 = -0.4; } else { l0 = kickRot; k0 = kneeRot; l1 = -0.1; k1 = -0.3; an0 = -0.4; }
      armOut = 0.6;
      this.spine.rotation.y = (p.kickSide > 0 ? 0.35 : -0.35) * Math.sin(u * Math.PI);
    }
    if (p.slide > 0) {
      b.rotation.z = 1.05; b.position.y = -0.58;
      l0 = 1.4; l1 = 1.0; k0 = 0; k1 = -0.9; armOut = 0.9; e0 = e1 = -0.3;
    }
    if (p.dive > 0 || (p.role === ROLE.GK && p.stun > 0 && !p.onGround)) {
      const right = { x: -Math.sin(p.yaw), z: Math.cos(p.yaw) };
      const lat = Math.sign(p.diveDir.x * right.x + p.diveDir.z * right.z) || 1;
      b.rotation.x = lat * 1.3;
      b.position.y = 0.4;
      a0 = a1 = Math.PI; armOut = 0.15; e0 = e1 = -0.1;
      l0 = 0.3; l1 = -0.2; k0 = -0.4; k1 = -0.2;
    } else if (p.role === ROLE.GK && p.stun > 0.2 && p.onGround) {
      b.rotation.x = 1.45; b.position.y = 0.15;
    }
    if (p.stun > 0.6 && p.role !== ROLE.GK && p.slide <= 0) { b.rotation.z = -1.45; b.position.y = 0.22; }
    if (p.celebrate > 0) {
      a0 = a1 = Math.PI * 0.92; armOut = 0.45; e0 = e1 = -0.2;
      b.position.y = Math.abs(Math.sin(p.celebrate * 7)) * 0.35;
    }
    if (p.holding) { a0 = a1 = -1.2; armOut = 0.12; e0 = e1 = -0.9; }
    else if (p.role === ROLE.GK && p.dive <= 0 && sp < 3 && p.celebrate <= 0 && p.stun <= 0) {
      // Keeper's set position: crouched, gloves ready.
      crouch = 0.14; a0 = a1 = -0.45; armOut = 0.55; e0 = e1 = -0.7;
      l0 = l1 = 0.35; k0 = k1 = -0.7; an0 = an1 = 0.35; this.spine.rotation.z = -0.25;
    }
    b.position.y -= crouch;

    const L = this.legs;
    L[0].hip.rotation.z = l0; L[0].knee.rotation.z = k0; L[0].ankle.rotation.z = an0;
    L[1].hip.rotation.z = l1; L[1].knee.rotation.z = k1; L[1].ankle.rotation.z = an1;
    const A = this.arms;
    A[0].shoulder.rotation.z = a0; A[1].shoulder.rotation.z = a1;
    A[0].elbow.rotation.z = -e0; A[1].elbow.rotation.z = -e1;
    for (const arm of A) arm.shoulder.rotation.x = -arm.side * armOut;

    // Head tracks the ball
    if (ball && this.spine.visible) {
      const dx = ball.x - p.pos.x, dz = ball.z - p.pos.z;
      let rel = Math.atan2(dz, dx) - p.yaw;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      const yaw = Math.max(-1.1, Math.min(1.1, rel));
      const dist = Math.hypot(dx, dz);
      const pitch = Math.max(-0.6, Math.min(0.5, Math.atan2(ball.y - 1.7, dist)));
      this.head.rotation.set(0, -yaw - this.spine.rotation.y, pitch);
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
