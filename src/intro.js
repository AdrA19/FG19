// Before a big match: the teams walk out of the tunnel, line up in front of the
// main stand, and the whole pitch is seen once. Only the picture: the players
// are lent to it like in a replay, and the match itself has not begun.
import * as THREE from 'three';
import { HALF_W, BOARD_Z } from './sim/constants.js';
import { strideRate } from './sim/player.js';
import { mainColour } from './sim/teams.js';

const WALK = 1.5, APART = 1.2; // m/s, and metres between two who walk behind each other
const TAU = Math.PI * 2, BLINK = 0.2;
const TALL = 2.7, WIDE = 4, OUT = 0.6; // the tunnel: how far it comes out past the boards
const ease = (u) => u * u * (3 - 2 * u);
const captain = (p) => (p.index === 6 ? 0 : p.role === 'GK' ? 1 : 2); // who goes first
const inkOn = (c) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)); return r * 0.3 + g * 0.59 + b * 0.11 > 140 ? '#17181b' : '#ffffff'; };

/** Above the tunnel: whose ground it is, or which nights these are. */
function sign(club, nights) {
  const c = document.createElement('canvas'), g = c.getContext('2d'), colour = nights ? '#17233f' : mainColour(club);
  c.width = 512; c.height = 64;
  g.fillStyle = colour; g.fillRect(0, 0, 512, 64);
  g.fillStyle = inkOn(colour); g.font = 'bold 40px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(nights ? 'EUROPEAN NIGHTS' : club.name.toUpperCase(), 256, 35, nights ? 370 : 488);
  if (nights) for (const s of [-1, 1]) { // a thin moon on either side
    g.beginPath(); g.arc(256 + s * 222, 32, 17, 0, TAU); g.fillStyle = '#d9b45b'; g.fill();
    g.beginPath(); g.arc(256 + s * 215, 28, 15, 0, TAU); g.fillStyle = colour; g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Intro {
  /** teams: home first. simple: for the two simplest kinds of graphics. nights: a match of European Nights. */
  constructor(match, teams, title, simple = false, nights = false) {
    this.nights = nights;
    this.title = title; this.teams = teams; this.cage = match.cage;
    this.t = 0; this.on = false; // on: running
    this.shots = this.cage ? [0, 5, 3] : [5, 5, 3]; // seconds of the walk, the line and the whole pitch
    this.long = this.shots.reduce((a, b) => a + b, 0);
    this.row = this.cage ? -2 : 8; // where they line up (z)
    this.light = this.cage ? 0 : 22; // between the line and the tunnel, so that both are in the shadow's reach
    this.stage = new THREE.Group(); this.stage.visible = false;
    if (this.cage) return;
    // A tunnel that is pulled out over the advertising boards. Its walls keep the sun out, and a black cloth hides what is behind it.
    const from = BOARD_Z - OUT, deep = OUT + 4, mid = from + deep / 2, Material = simple ? THREE.MeshLambertMaterial : THREE.MeshStandardMaterial;
    const walls = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new Material({ color: '#2b2d31' }), 3), o = new THREE.Object3D();
    [[-WIDE / 2 - 0.06, TALL / 2, 0.12, TALL], [WIDE / 2 + 0.06, TALL / 2, 0.12, TALL], [0, TALL + 0.06, WIDE + 0.24, 0.12]].forEach(([x, y, w, h], i) => {
      o.position.set(x, y, mid); o.scale.set(w, h, deep); o.updateMatrix(); walls.setMatrixAt(i, o.matrix);
    });
    walls.castShadow = walls.receiveShadow = true;
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(WIDE, TALL), new THREE.MeshBasicMaterial({ color: '#000000', fog: false }));
    cloth.position.set(0, TALL / 2, from + 0.45); cloth.rotation.y = Math.PI; // seen from the pitch
    const name = new THREE.Mesh(new THREE.PlaneGeometry(WIDE + 0.24, 0.53), new Material({ map: (this.pic = sign(teams[0].club, nights)) }));
    name.position.set(0, TALL + 0.385, from); name.rotation.y = Math.PI;
    this.stage.add(walls, cloth, name);
  }

  start() { this.on = this.stage.visible = true; this.t = 0; }
  /** False once it is over. */
  advance(dt) { this.t += dt; return this.t < this.long; }
  /** Which of the three is on: 0, 1 or 2, and how far it is, 0..1. */
  get now() {
    const [a, b, c] = this.shots;
    return this.t < a ? [0, this.t / a] : this.t < a + b ? [1, (this.t - a) / b] : [2, Math.min(1, (this.t - a - b) / c)];
  }
  /** How black the screen is: a blink from one to the next. */
  get dark() {
    const [a, b] = this.shots;
    return Math.max(0, ...[0, a, a + b, this.long].map((at) => 1 - Math.abs(this.t - at) / BLINK));
  }

  /** Put everyone where they are at this moment. Lent: whoever calls this puts them back. */
  place() {
    const [shot] = this.now;
    this.teams.forEach((team, n) => {
      const side = n ? 1 : -1;
      [...team.players].sort((p, q) => captain(p) - captain(q) || p.index - q.index).forEach((p, i) => {
        const walking = shot === 0;
        if (walking) p.pos.set(side * 0.7, 0, BOARD_Z - OUT - 0.4 + i * APART - this.t * WALK); else p.pos.set(side * (0.65 + i * 1.02), 0, this.row);
        p.vel.set(0, 0, walking ? -WALK : 0);
        p.yaw = walking ? -Math.PI / 2 : Math.PI / 2;
        p.animPhase = i * 1.9 + n + this.t * TAU * strideRate(WALK);
        p.slide = p.dive = p.stun = p.trip = p.kickAnim = p.celebrate = 0; p.holding = false; p.watch = false;
      });
    });
  }

  look(camera) {
    const [shot, u] = this.now, { row } = this;
    let fov = 40;
    if (shot === 0) { // low on the grass, going back as they come
      camera.position.set(3.1, 1.05, 31.5 - 3 * u);
      camera.lookAt(0, 1.45, 37.2 - 4 * u);
    } else if (shot === 1) { // along the line, face by face
      const far = 0.65 + (Math.max(...this.teams.map((t) => t.players.length)) - 1) * 1.02, x = (2 * ease(u) - 1) * far;
      camera.position.set(x, 1.66, row + 2.7);
      camera.lookAt(x + 0.9, 1.5, row);
    } else {
      const back = this.cage ? HALF_W - 1.5 : 26;
      camera.position.set(0, this.cage ? 2.2 : 3.2 + u, back + (this.cage ? 0 : 1.6 * u));
      camera.lookAt(0, 1.3, row);
      fov = 46;
    }
    if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
  }

  /** What stands at the bottom: { key, team, words }. team null: both of them. */
  get words() {
    const [shot, u] = this.now;
    if (shot !== 1) return { key: `both ${shot}`, team: null, words: '' };
    const n = u < 0.5 ? 0 : 1, team = this.teams[n], p = team.players.find((q) => q.index === 6);
    return { key: `team ${n}`, team, words: p ? `Captain: ${p.number} ${p.name}` : '' };
  }

  free() {
    this.on = false;
    this.stage.removeFromParent();
    this.stage.traverse((o) => { if (!o.isMesh) return; o.geometry.dispose(); o.material.map?.dispose(); o.material.dispose(); if (o.isInstancedMesh) o.dispose(); });
  }
}
