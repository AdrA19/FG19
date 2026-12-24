// The medic: once a knock has lasted its time, runs on from the nearest touchline with
// the bag, kneels down next to them, and runs off again when they are fit. Only to be
// seen, like the referee; when somebody sits down for it is decided in injuries.js.
import * as THREE from 'three';
import { Player, ROLE, strideRate } from '../sim/player.js';
import { angleDiff, clamp } from '../sim/vec.js';
import { HALF_L, HALF_W } from '../sim/constants.js';
import { PlayerView } from './players.js';
import { lowShade } from './light.js';

const RUN = 11, EDGE = HALF_W + 2.5, CLOSE = 0.85; // m/s; where they wait; how near they kneel
const CLUB = { id: -1, plain: true, shirt: '#dfe63c', trim: '#1c2b44', gk: '#dfe63c', shorts: '#1c2b44', socks: '#1c2b44', players: { 0: { skin: 1, hair: 0, boots: '#141414' } } };

let bag = null;
/** A green bag with a white cross on both sides, as one shape. */
function bagShape() {
  if (bag) return bag;
  const boxes = [[0.4, 0.24, 0.17, 0, 0, '#1f8a55'], [0.05, 0.14, 0.18, 0, 0, '#ffffff'], [0.14, 0.05, 0.18, 0, 0, '#ffffff'], [0.16, 0.03, 0.03, 0, 0.15, '#17181b']], pos = [], nor = [], col = [];
  for (const [w, h, d, x, y, colour] of boxes) {
    const g = new THREE.BoxGeometry(w, h, d).translate(x, y, 0).toNonIndexed(), c = new THREE.Color(colour);
    pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array);
    for (let i = 0; i < g.attributes.position.count; i++) col.push(c.r, c.g, c.b);
  }
  const geo = new THREE.BufferGeometry(), mat = lowShade(new THREE.MeshLambertMaterial({ vertexColors: true }));
  for (const [name, list] of [['position', pos], ['normal', nor], ['color', col]]) geo.setAttribute(name, new THREE.Float32BufferAttribute(list, 3));
  mat.userData.shared = true;
  return (bag = { geo, mat });
}

export class Medic {
  /** was: the one before, if only the graphics have changed. */
  constructor(match, scene, blocks, was = null) {
    this.m = match;
    this.p = new Player({ team: 2, index: 1, role: ROLE.MID, number: 0, home: { x: 0, z: 0 }, name: 'Medic', attrs: {}, squad: 0 });
    this.view = new PlayerView(this.p, CLUB, scene, blocks);
    const { geo, mat } = bagShape();
    this.bag = new THREE.Mesh(geo, mat);
    this.view.root.add(this.bag);
    this.now = was?.now || { x: 0, z: 0, vx: 0, vz: 0, yaw: 0, phase: 0, down: 0 };
    this.todo = was?.todo || []; this.job = was?.job || null; // { who, side }: who they are with; without who: on the way off
    this.view.root.visible = !!this.job;
  }

  /** Somebody's time is up. */
  call(e) {
    const who = this.m.players.find((p) => p.team === e.team && p.name === e.name);
    if (who) this.todo.push(who);
  }

  /** One picture further. */
  step(dt) {
    const { m, now: s } = this, needs = (p) => m.players.includes(p) && p.hurt === 'knock';
    if (dt <= 0) return;
    if (!this.job?.who || !needs(this.job.who)) {
      if (this.job?.who) this.job.who.sits = false;
      this.todo = this.todo.filter(needs);
      const next = this.todo.shift();
      if (next) {
        if (!this.job) { // from the nearest touchline
          const side = next.pos.z < 0 ? -1 : 1;
          Object.assign(s, { x: clamp(next.pos.x, -HALF_L, HALF_L), z: side * EDGE, vx: 0, vz: 0, yaw: side > 0 ? -Math.PI / 2 : Math.PI / 2, down: 0 });
          this.job = { side };
        }
        this.job.who = next;
      } else if (this.job) this.job.who = null;
    }
    const { job } = this;
    if (!job) return;
    let x = s.x, z = job.side * EDGE, look = null;
    if (job.who) { // beside them, on the side they come from
      const { pos, yaw } = job.who, l = (s.x - pos.x) * -Math.sin(yaw) + (s.z - pos.z) * Math.cos(yaw) < 0 ? -1 : 1;
      if (s.down < 0.05) job.l = l;
      x = pos.x - Math.sin(yaw) * job.l * CLOSE + Math.cos(yaw) * 0.3; z = pos.z + Math.cos(yaw) * job.l * CLOSE + Math.sin(yaw) * 0.3; look = job.who.pos;
    }
    const far = Math.hypot(x - s.x, z - s.z), there = !!job.who && far < 0.3 && job.who.stun > 0.3;
    if (job.who) job.who.sits = far < 6 && job.who.stun > 0.3 && job.who.slide <= 0 && (job.who.sits || job.who.stun > 1.5);
    if (!job.who && far < 0.4) { this.job = null; return; }
    s.down += ((there ? 1 : 0) - s.down) * (1 - Math.exp(-9 * dt));
    const v = there || s.down > 0.3 ? 0 : Math.min(RUN, job.who ? far * 5 + 0.6 : RUN * 0.6), wx = far > 0.01 ? (x - s.x) / far * v : 0, wz = far > 0.01 ? (z - s.z) / far * v : 0;
    const dx = wx - s.vx, dz = wz - s.vz, d = Math.hypot(dx, dz), k = d > 0 ? Math.min(1, (v ? 22 : 40) * dt / d) : 0;
    s.vx += dx * k; s.vz += dz * k; s.x += s.vx * dt; s.z += s.vz * dt;
    const pace = Math.hypot(s.vx, s.vz), to = pace > 1.5 || !look ? Math.atan2(s.vz, s.vx) : Math.atan2(look.z - s.z, look.x - s.x), turn = 10 * dt;
    s.yaw += clamp(angleDiff(s.yaw, to), -turn, turn);
    s.phase += dt * Math.PI * 2 * strideRate(pace);
  }

  /** on: false in replays and before the match. */
  draw(on, camera, ball, time) {
    const { p, view, now: s, bag: held } = this;
    view.root.visible = on && !!this.job;
    if (!view.root.visible) return;
    p.pos.set(s.x, 0, s.z); p.vel.set(s.vx, 0, s.vz); p.yaw = s.yaw; p.animPhase = s.phase; p.kneel = s.down > 0.02 && !!this.job.who && Math.hypot(s.vx, s.vz) < 1;
    view.update(camera, false, ball, time, 0);
    held.position.set(0.12 + 0.12 * s.down, 0.58 - 0.46 * s.down, -0.36 - 0.12 * s.down); // in the left hand, or put down
    held.rotation.z = (1 - s.down) * 0.12 * Math.sin(s.phase);
  }
}
