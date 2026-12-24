// The referee on the pitch: follows play a little behind and to the side of it,
// comes over to show a card and points the way of a free kick. Only to be seen:
// the match decides everything by itself and the ball never hits them. Not in
// the cage or in practice, nor when you have the whistle yourself.
import * as THREE from 'three';
import { Player, ROLE, strideRate } from '../sim/player.js';
import { angleDiff, clamp } from '../sim/vec.js';
import { HALF_L, HALF_W, BOX_DEPTH } from '../sim/constants.js';
import { PlayerView } from './players.js';
import { lowShade } from './light.js';

const WALK = 2.2, JOG = 4.4, RUN = 8, SHORT = 2.4; // m/s; how close they come with a card
const CARDS = { yellow: '#f2cf1d', red: '#cf2027' };
const UP = 2.85, OUT = 1.55; // the arm: a card held high, pointing
// Black, unless somebody plays in that: then what looks least like all of them.
const KITS = [['#1d1d1f', '#e9e7df'], ['#e6cf2c', '#1d1d1f'], ['#38b3bd', '#1d1d1f'], ['#c8354a', '#1d1d1f']];
const card = { geo: new THREE.BoxGeometry(0.01, 0.17, 0.12), mat: lowShade(new THREE.MeshLambertMaterial({ color: CARDS.yellow })) };
card.mat.userData.shared = true;

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const unlike = (a, b) => { const p = rgb(a), q = rgb(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
function dressFor(m) {
  const worn = m.teams.flatMap(({ club }) => [club.art?.colours?.shirt || club.shirt, club.gkArt?.colours?.shirt || club.gk]).filter((c) => /^#[0-9a-f]{6}$/i.test(c));
  const far = KITS.map(([shirt]) => Math.min(999, ...worn.map((c) => unlike(shirt, c)))), at = far[0] > 90 ? 0 : far.indexOf(Math.max(...far));
  return KITS[at];
}

export class Official {
  /** now: where they were, if only the graphics have changed. */
  constructor(match, scene, blocks, now = null) {
    this.m = match;
    const [shirt, trim] = dressFor(match), who = Math.abs(Math.floor(match.opts.seed || 0)) % 90;
    const club = { id: -1, plain: true, shirt, trim, gk: shirt, shorts: '#1d1d1f', socks: '#1d1d1f', players: { [who]: { skin: who % 2, hair: [0, 1, 4][who % 3], boots: '#141414' } } };
    this.p = new Player({ team: 2, index: 0, role: ROLE.MID, number: 0, home: { x: 0, z: 0 }, name: 'Referee', attrs: {}, squad: who });
    this.view = new PlayerView(this.p, club, scene, blocks);
    this.card = new THREE.Mesh(card.geo, card.mat);
    this.card.position.y = -0.17;
    this.view.bones.hand1.add(this.card);
    this.now = now || { t: 0, x: 0, z: -7, vx: 0, vz: 0, yaw: Math.PI / 2, phase: 0, arm: 0, lift: UP, card: null };
    this.lead = 0; // which way play goes, -1..1: it takes them a moment to turn round
    this.side = 1; this.going = false; this.was = match.state;
    this.job = null; // a card to show, or a direction to point: { to, x, z, colours, t, up }
  }

  /** A card is given. */
  book(e) {
    const { players, restart, ball } = this.m, to = players.find((p) => p.team === e.team && p.name === e.name) || null, at = to?.pos || restart?.at || ball.pos;
    this.job = { to, x: at.x, z: at.z, colours: e.second ? ['yellow', 'red'] : [e.color === 'red' ? 'red' : 'yellow'], t: 0, up: false };
  }
  /** A free kick or a penalty: they point the way. */
  point(e) {
    const { teams, restart } = this.m;
    if (!restart || this.job?.colours) return;
    const dir = teams[e.team].attackDir;
    this.job = { to: null, x: e.kind === 'penalty' ? dir * HALF_L : this.now.x + dir * 20, z: e.kind === 'penalty' ? 0 : this.now.z, colours: null, t: 0, up: true };
  }

  /** Where to be. */
  spot() {
    const { m } = this, r = m.restart, at = r?.at || m.ball.pos, dir = m.teams[r?.team ?? m.ball.owner?.team ?? m.lastOwnerTeam ?? 0]?.attackDir ?? 1;
    if (m.state === 'halftime' || m.state === 'fulltime') return [0, 3];
    if (r?.type === 'kickoff' || m.state === 'kickoff') return [-dir * 4, -8];
    if (r?.type === 'penalty') return [dir * (HALF_L - BOX_DEPTH * 0.7), 9];
    if (r?.type === 'corner') return [dir * (HALF_L - BOX_DEPTH - 2), Math.sign(at.z || 1) * -5];
    if (r?.type === 'goalkick') return [-dir * (HALF_L - 34), 9];
    if (Math.abs(at.z) > 5) this.side = at.z > 0 ? -1 : 1; // on the inside of it
    return [clamp(at.x - this.lead * 9, -HALF_L + 8, HALF_L - 8), clamp(at.z + this.side * 9, -HALF_W + 4, HALF_W - 4)];
  }

  /** One picture further. */
  step(dt) {
    const { m, now: s, job } = this;
    if (dt <= 0) return;
    const team = m.ball.owner?.team ?? m.lastOwnerTeam;
    if (m.teams[team]) this.lead += (m.teams[team].attackDir - this.lead) * (1 - Math.exp(-0.8 * dt));
    let [x, z] = this.spot(), far = Math.hypot(x - s.x, z - s.z);
    // Everyone is put in place for a set piece, and so are they.
    if (m.state !== this.was) {
      this.was = m.state;
      if (!job?.colours && far > 8 && (m.state === 'kickoff' || (m.state === 'restart' && m.restart?.type !== 'throw'))) { s.x = x; s.z = z; s.vx = s.vz = far = 0; }
    }
    let look = m.ball.pos, still = false;
    if (job) {
      job.t += dt;
      const { to } = job;
      if (to && !job.up && m.players.includes(to)) { job.x = to.pos.x; job.z = to.pos.z; }
      look = job;
      if (job.colours) {
        far = Math.hypot(job.x - s.x, job.z - s.z);
        if (!job.up && (far < SHORT + 0.3 || job.t > 1.4)) { job.up = true; job.t = 0; }
        const k = far > 0.01 ? (far - SHORT) / far : 0;
        x = s.x + (job.x - s.x) * k; z = s.z + (job.z - s.z) * k; far = Math.max(0, far - SHORT);
      }
      still = job.up;
      const n = job.colours ? job.colours.length : 1;
      if (job.up && job.colours) s.card = job.colours[Math.min(n - 1, Math.floor(job.t / 0.9))];
      if (job.up && job.t > (job.colours ? 0.9 + n * 0.8 : 1.3)) this.job = null;
    }
    if (job?.up) s.lift += ((job.colours ? UP : OUT) - s.lift) * (s.arm < 0.05 ? 1 : 1 - Math.exp(-9 * dt)); // it comes down from where it was
    s.arm += ((job?.up ? 1 : 0) - s.arm) * (1 - Math.exp(-9 * dt));
    if (!job?.colours && s.arm < 0.3) s.card = null;

    // Off when play has moved away from them, and not at every little pass.
    this.going = !still && (job?.colours ? far > 0.1 : far > (this.going ? 1 : 4.5));
    const v = this.going ? Math.min(far * 1.6, job?.colours || far > 15 ? RUN : far > 6 ? JOG : WALK) : 0;
    let wx = far > 0.01 ? (x - s.x) / far * v : 0, wz = far > 0.01 ? (z - s.z) / far * v : 0;
    if (!still) { // out of everybody's way, and yours most of all
      const from = (px, pz, r) => { const dx = s.x - px, dz = s.z - pz, d = Math.hypot(dx, dz); if (d < r && d > 0.01) { wx += dx / d * (r - d) * 3; wz += dz / d * (r - d) * 3; } };
      for (const p of m.players) if (p !== job?.to) from(p.pos.x, p.pos.z, p === m.human ? 3 : 1.4);
      if (!job) from(m.ball.pos.x, m.ball.pos.z, 4);
    }
    const fast = Math.hypot(wx, wz), cap = fast > RUN ? RUN / fast : 1, dx = wx * cap - s.vx, dz = wz * cap - s.vz, d = Math.hypot(dx, dz), k = d > 0 ? Math.min(1, 9 * dt / d) : 0;
    s.vx += dx * k; s.vz += dz * k;
    s.x = clamp(s.x + s.vx * dt, -HALF_L - 2, HALF_L + 2); s.z = clamp(s.z + s.vz * dt, -HALF_W - 2, HALF_W + 2);
    const pace = Math.hypot(s.vx, s.vz), to = pace > 2.6 ? Math.atan2(s.vz, s.vx) : Math.atan2(look.z - s.z, look.x - s.x), turn = 8 * dt;
    s.yaw += clamp(angleDiff(s.yaw, to), -turn, turn);
    s.phase += dt * Math.PI * 2 * strideRate(pace);
    s.t = m.time;
  }

  /** Draw them as they are now, or were: one of the `now`s, kept by a replay. */
  draw(s, camera, ball, time) {
    const { p, view, card: held } = this;
    view.root.visible = !!s;
    if (!s) return;
    p.pos.set(s.x, 0, s.z); p.vel.set(s.vx, 0, s.vz); p.yaw = s.yaw; p.animPhase = s.phase;
    view.update(camera, false, ball, time, 0);
    held.visible = !!s.card;
    if (s.card) card.mat.color.set(CARDS[s.card]);
    if (s.arm < 0.01) return;
    const { arm1, elbow1 } = view.bones, a = s.arm, to = (r, v) => r + (v - r) * a;
    arm1.rotation.set(to(arm1.rotation.x, -0.08), to(arm1.rotation.y, 0), to(arm1.rotation.z, s.lift));
    elbow1.rotation.z = to(elbow1.rotation.z, 0.06);
  }
}
