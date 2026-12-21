import * as THREE from 'three';
import { ROLE } from '../sim/player.js';

const SKINS = ['#f1c7a5', '#d9a47c', '#a86f4c', '#7a4b31', '#e8b893', '#5c3a26'];
const HAIR = ['#1b130d', '#3b2414', '#6b4a2a', '#c9a15d', '#111111', '#7b3d1a'];

function numberTexture(n, shirt, trim) {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = shirt; g.fillRect(0, 0, 128, 128);
  g.fillStyle = trim;
  g.font = 'bold 84px Arial, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(String(n), 64, 70);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function labelTexture(n, color, highlight) {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  g.beginPath(); g.arc(32, 32, 26, 0, Math.PI * 2);
  g.fillStyle = color; g.fill();
  g.lineWidth = 5; g.strokeStyle = highlight ? '#ffe14d' : 'rgba(255,255,255,0.9)'; g.stroke();
  g.fillStyle = '#fff';
  g.font = 'bold 28px Arial, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(String(n), 32, 34);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const GEO = {
  thigh: box(0.16, 0.46, 0.16),
  shin: box(0.12, 0.44, 0.12),
  boot: box(0.27, 0.09, 0.12),
  shorts: box(0.3, 0.24, 0.42),
  torso: box(0.24, 0.56, 0.42),
  upperArm: box(0.1, 0.3, 0.1),
  foreArm: box(0.085, 0.3, 0.085),
  head: new THREE.SphereGeometry(0.12, 16, 12),
  hair: new THREE.SphereGeometry(0.125, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2),
  neck: new THREE.CylinderGeometry(0.05, 0.06, 0.1, 8),
  glove: box(0.1, 0.12, 0.12),
};

export class PlayerView {
  constructor(player, club, scene) {
    this.p = player;
    const isGK = player.role === ROLE.GK;
    const shirtColor = isGK ? club.gk : club.shirt;
    const rng = Math.abs(Math.sin(player.team * 31 + player.index * 7.3));
    const skin = new THREE.MeshStandardMaterial({ color: SKINS[Math.floor(rng * 97) % SKINS.length], roughness: 0.8 });
    const hair = new THREE.MeshStandardMaterial({ color: HAIR[Math.floor(rng * 53) % HAIR.length], roughness: 0.9 });
    const shirt = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.7 });
    const shorts = new THREE.MeshStandardMaterial({ color: isGK ? '#222' : club.shorts, roughness: 0.75 });
    const socks = new THREE.MeshStandardMaterial({ color: isGK ? '#222' : club.socks, roughness: 0.8 });
    const boots = new THREE.MeshStandardMaterial({ color: player.index % 3 ? '#111' : '#f4f4f4', roughness: 0.5 });
    const glove = new THREE.MeshStandardMaterial({ color: '#e9ff3b' });

    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);
    this.root = root; this.body = body;
    const cast = (m) => { m.castShadow = true; return m; };

    // Legs
    this.legs = [];
    for (const side of [-1, 1]) {
      const hip = new THREE.Group();
      hip.position.set(0, 0.93, side * 0.11);
      const thigh = cast(new THREE.Mesh(GEO.thigh, skin));
      thigh.position.y = -0.23;
      hip.add(thigh);
      const knee = new THREE.Group();
      knee.position.y = -0.46;
      const shin = cast(new THREE.Mesh(GEO.shin, socks));
      shin.position.y = -0.22;
      const boot = cast(new THREE.Mesh(GEO.boot, boots));
      boot.position.set(0.05, -0.43, 0);
      knee.add(shin, boot);
      hip.add(knee);
      body.add(hip);
      this.legs.push({ hip, knee });
    }
    const sh = cast(new THREE.Mesh(GEO.shorts, shorts));
    sh.position.y = 0.92;
    body.add(sh);
    this.shorts = sh;

    // Upper body (hidden for the first-person player)
    const upper = new THREE.Group();
    body.add(upper);
    this.upper = upper;
    const torso = cast(new THREE.Mesh(GEO.torso, shirt));
    torso.position.y = 1.31;
    upper.add(torso);
    const num = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.26), new THREE.MeshStandardMaterial({ map: numberTexture(player.number, shirtColor, club.trim) }));
    num.position.set(-0.121, 1.36, 0);
    num.rotation.y = -Math.PI / 2;
    upper.add(num);
    const neck = new THREE.Mesh(GEO.neck, skin);
    neck.position.y = 1.62;
    upper.add(neck);
    const head = cast(new THREE.Mesh(GEO.head, skin));
    head.position.y = 1.73;
    const hairM = new THREE.Mesh(GEO.hair, hair);
    hairM.position.y = 1.745;
    hairM.rotation.z = 0.25;
    upper.add(head, hairM);
    this.arms = [];
    for (const side of [-1, 1]) {
      const shoulder = new THREE.Group();
      shoulder.position.set(0, 1.54, side * 0.27);
      const ua = cast(new THREE.Mesh(GEO.upperArm, shirt));
      ua.position.y = -0.15;
      const elbow = new THREE.Group();
      elbow.position.y = -0.3;
      const fa = cast(new THREE.Mesh(GEO.foreArm, skin));
      fa.position.y = -0.15;
      elbow.add(fa);
      if (isGK) { const gl = new THREE.Mesh(GEO.glove, glove); gl.position.y = -0.32; elbow.add(gl); }
      shoulder.add(ua, elbow);
      upper.add(shoulder);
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

  setFirstPerson(on) {
    this.upper.visible = !on;
  }

  setHighlight(on) {
    if (on === this.labelHighlighted) return;
    this.labelHighlighted = on;
    this.labelMat.map.dispose();
    this.labelMat.map = labelTexture(this.p.number, this.labelColor, on);
    this.labelMat.needsUpdate = true;
  }

  update(cam, showLabel) {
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

    // Running cycle
    const swing = Math.sin(ph) * (0.15 + 0.85 * run);
    let l0 = swing, l1 = -swing;
    let k0 = -Math.max(0, -Math.cos(ph)) * (0.3 + 1.2 * run);
    let k1 = -Math.max(0, Math.cos(ph)) * (0.3 + 1.2 * run);
    let a0 = -swing * 0.9, a1 = swing * 0.9;
    let armOut = 0.1;
    b.rotation.z = -run * 0.18; // lean into the run
    b.position.y = Math.abs(Math.sin(ph)) * 0.05 * run;

    if (p.kickAnim > 0) {
      const u = 1 - p.kickAnim;
      const kickRot = u < 0.35 ? -1.1 * (u / 0.35) : -1.1 + 2.6 * Math.min(1, (u - 0.35) / 0.3);
      const kneeRot = u < 0.35 ? -1.3 * (u / 0.35) : -1.3 * Math.max(0, 1 - (u - 0.35) / 0.25);
      if (p.kickSide > 0) { l1 = kickRot; k1 = kneeRot; l0 = -0.15; } else { l0 = kickRot; k0 = kneeRot; l1 = -0.15; }
      armOut = 0.7;
    }
    if (p.slide > 0) {
      b.rotation.z = 1.05; b.position.y = -0.55;
      l0 = 1.4; l1 = 1.0; k0 = 0; k1 = -0.8; armOut = 0.8;
    }
    if (p.dive > 0 || (p.role === ROLE.GK && p.stun > 0 && !p.onGround)) {
      // Lateral dive: roll the body toward the dive direction.
      const right = { x: -Math.sin(p.yaw), z: Math.cos(p.yaw) };
      const lat = Math.sign(p.diveDir.x * right.x + p.diveDir.z * right.z) || 1;
      b.rotation.x = lat * 1.25;
      b.position.y = 0.35;
      a0 = a1 = Math.PI; armOut = 0.2;
    } else if (p.role === ROLE.GK && p.stun > 0.2 && p.onGround) {
      b.rotation.x = 1.4; b.position.y = 0.15;
    }
    if (p.stun > 0 && p.role !== ROLE.GK && p.slide <= 0 && p.stun > 0.6) {
      b.rotation.z = -1.4; b.position.y = 0.2; // knocked down
    }
    if (p.celebrate > 0) {
      a0 = a1 = Math.PI * 0.95; armOut = 0.5;
      b.position.y = Math.abs(Math.sin(p.celebrate * 7)) * 0.35;
    }
    if (p.holding) { a0 = a1 = -1.1; armOut = 0.15; }
    else if (p.role === ROLE.GK && p.dive <= 0 && sp < 3 && p.celebrate <= 0) { a0 = a1 = -0.5; armOut = 0.6; }

    this.legs[0].hip.rotation.z = l0; this.legs[0].knee.rotation.z = k0;
    this.legs[1].hip.rotation.z = l1; this.legs[1].knee.rotation.z = k1;
    for (const [i, arm] of this.arms.entries()) {
      arm.shoulder.rotation.z = i === 0 ? a0 : a1;
      arm.shoulder.rotation.x = -arm.side * armOut;
      arm.elbow.rotation.z = 0.5 + run * 0.6;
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
