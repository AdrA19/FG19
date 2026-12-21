import * as THREE from 'three';
import { ROLE } from '../sim/player.js';

const SKINS = ['#f1c7a5', '#d9a47c', '#a86f4c', '#7a4b31', '#e8b893', '#5c3a26', '#c68a62'];
const HAIR = ['#1b130d', '#3b2414', '#6b4a2a', '#c9a15d', '#111111', '#7b3d1a', '#2a2a2a'];
const BOOTS = ['#111111', '#f4f4f4', '#ff4f1f', '#18c3ff', '#d8ff2e', '#ff2e8a'];

// ------------------------------------------------------------ textures
function shirtTexture(base, trim, number, name, isGK) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, 256, 256);
  // subtle fabric shading + side panels
  const grad = g.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0, 'rgba(0,0,0,0.18)'); grad.addColorStop(0.2, 'rgba(0,0,0,0)');
  grad.addColorStop(0.8, 'rgba(0,0,0,0)'); grad.addColorStop(1, 'rgba(0,0,0,0.18)');
  g.fillStyle = grad; g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 3) { g.fillStyle = `rgba(255,255,255,${0.025 + Math.random() * 0.02})`; g.fillRect(0, y, 256, 1); }
  g.fillStyle = trim;
  g.fillRect(0, 0, 256, 10); // collar band
  // CylinderGeometry UVs: u=0.25 faces +x (front), u=0.75 the back, u=0/0.5 the sides.
  if (!isGK) { g.fillRect(0, 0, 5, 256); g.fillRect(251, 0, 5, 256); g.fillRect(125, 0, 6, 256); }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = trim;
  g.font = 'bold 24px Arial, sans-serif';
  g.fillText(String(number), 84, 66); // small chest number
  g.font = 'bold 92px Arial, sans-serif';
  g.fillText(String(number), 192, 152);
  g.font = 'bold 18px Arial, sans-serif';
  g.fillText(name.split(' ').pop().toUpperCase(), 192, 80);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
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

// ------------------------------------------------------------ geometry
const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 4, 10);
const GEO = {
  thigh: cap(0.078, 0.3),
  shin: cap(0.058, 0.32),
  shortLeg: new THREE.CylinderGeometry(0.098, 0.105, 0.2, 12, 1, true),
  boot: cap(0.052, 0.15),
  stud: new THREE.BoxGeometry(0.2, 0.02, 0.07),
  pelvis: new THREE.CylinderGeometry(0.17, 0.185, 0.24, 14),
  torso: new THREE.CylinderGeometry(0.205, 0.165, 0.56, 18, 1),
  shoulders: new THREE.SphereGeometry(0.2, 16, 10),
  sleeve: new THREE.CylinderGeometry(0.066, 0.06, 0.17, 10),
  upperArm: cap(0.048, 0.2),
  foreArm: cap(0.042, 0.2),
  hand: new THREE.SphereGeometry(0.047, 10, 8),
  glove: new THREE.SphereGeometry(0.068, 10, 8),
  neck: new THREE.CylinderGeometry(0.055, 0.062, 0.12, 10),
  head: new THREE.SphereGeometry(0.112, 20, 16),
  hairCap: new THREE.SphereGeometry(0.118, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
  afro: new THREE.SphereGeometry(0.15, 16, 12),
  bun: new THREE.SphereGeometry(0.05, 10, 8),
  ear: new THREE.SphereGeometry(0.026, 8, 6),
  eye: new THREE.SphereGeometry(0.014, 8, 6),
  nose: new THREE.ConeGeometry(0.018, 0.045, 6),
};

// ------------------------------------------------------------ view
export class PlayerView {
  constructor(player, club, scene) {
    this.p = player;
    const isGK = player.role === ROLE.GK;
    const seed = Math.abs(Math.sin(player.team * 31.7 + player.index * 7.31) * 1000);
    const pick = (arr, k) => arr[Math.floor(seed * k) % arr.length];
    const shirtColor = isGK ? club.gk : club.shirt;
    const mat = (color, rough = 0.75, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, ...extra });
    const skin = mat(pick(SKINS, 1.3), 0.6);
    const hair = mat(pick(HAIR, 2.1), 0.9);
    const shirt = new THREE.MeshStandardMaterial({ map: shirtTexture(shirtColor, club.trim, player.number, player.name, isGK), roughness: 0.68 });
    const plainShirt = mat(shirtColor, 0.7);
    const shorts = mat(isGK ? '#1d1d1d' : club.shorts, 0.72);
    const socks = mat(isGK ? '#1d1d1d' : club.socks, 0.8);
    const boots = mat(pick(BOOTS, 3.7), 0.35, { metalness: 0.1 });
    const dark = mat('#141414', 0.5);
    const glove = mat('#e9ff3b', 0.6);

    const cast = (m) => { m.castShadow = true; return m; };
    const add = (parent, geo, material, x = 0, y = 0, z = 0, shadow = true) => {
      const m = new THREE.Mesh(geo, material);
      m.position.set(x, y, z);
      if (shadow) cast(m);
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
    const pelvis = add(hips, GEO.pelvis, shorts, 0, -0.02, 0);
    pelvis.scale.set(0.72, 1, 1);
    this.legs = [];
    for (const side of [-1, 1]) {
      const hip = new THREE.Group();
      hip.position.set(0, -0.06, side * 0.1);
      add(hip, GEO.shortLeg, shorts, 0, -0.08, 0);
      add(hip, GEO.thigh, skin, 0, -0.22, 0);
      const knee = new THREE.Group();
      knee.position.y = -0.44;
      add(knee, GEO.shin, socks, 0, -0.2, 0);
      const ankle = new THREE.Group();
      ankle.position.y = -0.41;
      const boot = add(ankle, GEO.boot, boots, 0.05, -0.02, 0);
      boot.rotation.z = Math.PI / 2;
      boot.scale.set(0.75, 1, 1.05);
      add(ankle, GEO.stud, dark, 0.05, -0.065, 0, false);
      knee.add(ankle);
      hip.add(knee);
      hips.add(hip);
      this.legs.push({ hip, knee, ankle });
    }

    // Spine: torso, arms, head (hidden in first person)
    const spine = new THREE.Group();
    hips.add(spine);
    this.spine = spine;
    const torso = add(spine, GEO.torso, shirt, 0, 0.33, 0);
    torso.scale.set(0.66, 1, 1);
    const shoulders = add(spine, GEO.shoulders, plainShirt, 0, 0.55, 0);
    shoulders.scale.set(0.62, 0.42, 1.18);
    const neckG = new THREE.Group();
    neckG.position.y = 0.62;
    spine.add(neckG);
    add(neckG, GEO.neck, skin, 0, 0.02, 0);
    const head = new THREE.Group();
    head.position.y = 0.15;
    neckG.add(head);
    this.head = head;
    const skull = add(head, GEO.head, skin);
    skull.scale.set(1, 1.1, 0.95);
    for (const s of [-1, 1]) {
      add(head, GEO.ear, skin, -0.005, 0, s * 0.105, false);
      add(head, GEO.eye, dark, 0.098, 0.022, s * 0.038, false);
    }
    const nose = add(head, GEO.nose, skin, 0.112, -0.005, 0, false);
    nose.rotation.z = -Math.PI / 2;
    const style = Math.floor(seed * 5.3) % 5;
    if (style === 0) { const a = add(head, GEO.afro, hair, -0.02, 0.06, 0); a.scale.set(1, 0.85, 1); }
    else {
      // Cap tilted back so it covers the crown and the back of the head.
      const hc = add(head, GEO.hairCap, hair, -0.012, 0.0, 0);
      hc.rotation.z = 0.55;
      if (style === 1) { hc.scale.set(1.06, 1.15, 1.04); add(head, GEO.bun, hair, -0.12, 0.07, 0); }
      else if (style === 2) hc.scale.set(1.02, 1.02, 1.0); // short crop
      else hc.scale.set(1.08, 1.2, 1.06);
    }

    this.arms = [];
    for (const side of [-1, 1]) {
      const shoulder = new THREE.Group();
      shoulder.position.set(0, 0.53, side * 0.225);
      add(shoulder, GEO.sleeve, plainShirt, 0, -0.06, 0);
      add(shoulder, GEO.upperArm, isGK ? plainShirt : skin, 0, -0.16, 0);
      const elbow = new THREE.Group();
      elbow.position.y = -0.3;
      add(elbow, GEO.foreArm, isGK ? plainShirt : skin, 0, -0.13, 0);
      add(elbow, isGK ? GEO.glove : GEO.hand, isGK ? glove : skin, 0, -0.27, 0);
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
