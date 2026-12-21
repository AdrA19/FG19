import { V3, clamp, makeRng, dirFromYaw } from './vec.js';
import { Ball, solveElevation } from './ball.js';
import { Player, ROLE } from './player.js';
import { makeAttrs, makeName } from './teams.js';
import { FORMATIONS, defaultTactics, applyFormation, adaptAI, MENTALITY } from './tactics.js';
import {
  HALF_L, HALF_W, GOAL_W, GOAL_H, BALL_R, PLAYER_R, HEAD_H, BOX_DEPTH, BOX_W,
  CIRCLE_R, PEN_SPOT, BALL_ROLL_DECEL, G, SIM_DT,
} from './constants.js';
import { thinkTeam } from './ai.js';

const DIFFICULTY = {
  amateur: { aiQuality: 0.68, react: 0.38, decide: 0.45, gk: 0.6 },
  pro: { aiQuality: 0.8, react: 0.26, decide: 0.3, gk: 0.78 },
  world: { aiQuality: 0.92, react: 0.16, decide: 0.18, gk: 0.92 },
};

const SHIRT_NUMBERS = [1, 2, 4, 5, 3, 8, 6, 10, 7, 9, 11];
const tmpA = new V3();
const tmpB = new V3();

export class Match {
  constructor(opts = {}) {
    this.opts = Object.assign({ halfSeconds: 240, difficulty: 'pro', humanTeam: 0, playerLock: false, seed: 7, clubs: null, autoSwitch: true }, opts);
    this.rng = makeRng(this.opts.seed);
    this.diff = DIFFICULTY[this.opts.difficulty] || DIFFICULTY.pro;
    this.ball = new Ball();
    this.time = 0;
    this.clock = 0;
    this.half = 1;
    this.state = 'kickoff';
    this.stateTime = 0;
    this.events = [];
    this.players = [];
    this.lastKick = { time: -10, player: null, kind: null };
    this.passTarget = null;
    this.passRequest = null; // {player, time} human calling for the ball
    this.offsideFlags = new Set();
    this.restart = null;
    this.stats = [{ shots: 0, onTarget: 0, passes: 0, possession: 0 }, { shots: 0, onTarget: 0, passes: 0, possession: 0 }];

    this.teams = [0, 1].map((id) => ({
      id,
      club: this.opts.clubs ? this.opts.clubs[id] : null,
      attackDir: id === 0 ? 1 : -1,
      score: 0,
      players: [],
      tactics: Object.assign(defaultTactics(), this.opts.tactics ? this.opts.tactics[id] : null),
      wonAt: -10,
    }));
    for (const team of this.teams) {
      const quality = this.opts.humanTeam === team.id ? 0.82 : this.diff.aiQuality;
      (FORMATIONS[team.tactics.formation] || FORMATIONS['4-3-3']).forEach((slot, i) => {
        const attrs = makeAttrs(slot.role, this.rng, quality);
        if (slot.role === ROLE.GK && team.id !== this.opts.humanTeam) attrs.keeper = this.diff.gk;
        const p = new Player({ team: team.id, index: i, role: slot.role, number: SHIRT_NUMBERS[i], home: { x: slot.x, z: slot.z }, name: makeName(this.rng), attrs });
        team.players.push(p);
        this.players.push(p);
      });
      applyFormation(team);
    }
    this.human = null;
    if (this.opts.humanTeam !== null && this.opts.humanTeam !== undefined) {
      const t = this.teams[this.opts.humanTeam];
      this.setHuman(t.players[9]); // the striker
    }
    this.kickoffTeam = 0;
    this.setupKickoff(0);
  }

  // One predicted ball trajectory per tick, shared by all AI queries.
  predictBall(t, out = new V3()) {
    if (this.pathTick !== this.tick) {
      this.pathTick = this.tick;
      if (!this.path) { this.path = []; for (let i = 0; i <= 30; i++) this.path.push(new V3()); }
      const sim = this.pathBall || (this.pathBall = new Ball());
      sim.pos.copy(this.ball.pos); sim.prev.copy(this.ball.pos); sim.vel.copy(this.ball.vel); sim.spin.copy(this.ball.spin);
      this.path[0].copy(sim.pos);
      for (let i = 1; i <= 30; i++) { sim.step(0.05); sim.step(0.05); this.path[i].copy(sim.pos); }
      sim.events.length = 0;
    }
    const f = Math.min(Math.max(t, 0) / 0.1, 29.999);
    const i = Math.floor(f), k = f - i;
    const a = this.path[i], c = this.path[i + 1];
    return out.set(a.x + (c.x - a.x) * k, a.y + (c.y - a.y) * k, a.z + (c.z - a.z) * k);
  }

  emit(type, data = {}) { this.events.push({ type, time: this.time, ...data }); }

  setHuman(p) {
    if (this.human === p) return;
    if (this.human) { this.human.isHuman = false; this.human.input.faceYaw = null; }
    this.human = p;
    if (p) { p.isHuman = true; this.emit('switch', { player: p }); }
  }

  goalX(teamId) { return -this.teams[teamId].attackDir * HALF_L; } // own goal line x
  attackGoalX(teamId) { return this.teams[teamId].attackDir * HALF_L; }
  opponents(teamId) { return this.teams[1 - teamId].players; }

  // ------------------------------------------------------------------ setup
  setupKickoff(teamId) {
    this.kickoffTeam = teamId;
    this.ball.reset(0, 0);
    this.ball.lastTouch = null;
    this.passTarget = null;
    this.offsideFlags.clear();
    for (const team of this.teams) {
      const d = team.attackDir;
      team.players.forEach((p, i) => {
        const slot = p.home;
        let x = Math.min(slot.x * 0.95, -1.5);
        let z = slot.z;
        if (team.id !== teamId && p.role !== ROLE.GK) x = Math.min(x, -CIRCLE_R - 1);
        p.pos.set(x * d, 0, z * d);
        p.vel.set(0, 0, 0);
        p.yaw = d > 0 ? 0 : Math.PI;
        p.stun = p.slide = p.dive = 0; p.holding = false; p.stamina = Math.max(p.stamina, 0.6);
      });
    }
    // Taker on the ball, partner beside.
    const t = this.teams[teamId];
    const taker = t.players[9];
    taker.pos.set(-0.5 * t.attackDir, 0, 0);
    t.players[8].pos.set(-1 * t.attackDir, 0, -8 * t.attackDir);
    this.beginRestart('kickoff', teamId, new V3(0, 0, 0), taker);
  }

  beginRestart(type, teamId, at, taker = null) {
    const team = this.teams[teamId];
    this.state = 'restart';
    this.stateTime = 0;
    this.passTarget = null;
    this.offsideFlags.clear();
    const ballY = type === 'throw' ? 0 : BALL_R;
    this.ball.reset(at.x, at.z);
    this.ball.pos.y = ballY || BALL_R;
    for (const p of this.players) { p.holding = false; p.slide = 0; p.dive = 0; }
    if (!taker) {
      let best = null, bd = 1e9;
      for (const p of team.players) {
        if ((type === 'goalkick') !== (p.role === ROLE.GK)) continue;
        if (type === 'penalty' && p.role === ROLE.GK) continue;
        // Prefer the human for set pieces when they are close enough.
        const d = p.pos.distXZ(at) - (p.isHuman ? 12 : 0);
        if (d < bd) { bd = d; best = p; }
      }
      taker = best;
    }
    // Stand the taker behind the ball, facing into the pitch.
    const toward = type === 'goalkick' || type === 'kickoff' || type === 'penalty' || type === 'freekick'
      ? new V3(this.attackGoalX(teamId) - at.x, 0, -at.z * 0.3) : new V3(-at.x * 0.5, 0, -at.z);
    if (type === 'penalty') toward.set(this.attackGoalX(teamId) - at.x, 0, 0);
    toward.normalizeXZ();
    taker.pos.set(at.x - toward.x * 0.7, 0, at.z - toward.z * 0.7);
    taker.vel.set(0, 0, 0);
    taker.yaw = Math.atan2(toward.z, toward.x);
    if (team.id === this.opts.humanTeam && !this.opts.playerLock && taker.role !== ROLE.GK) this.setHuman(taker);
    this.restart = { type, team: teamId, at: at.clone(), taker };
    const labels = { throw: 'Throw-in', corner: 'Corner', goalkick: 'Goal kick', freekick: 'Free kick', penalty: 'PENALTY!', kickoff: 'Kick-off' };
    this.emit('restart', { kind: type, team: teamId, text: labels[type] });
    if (type === 'penalty') {
      // everyone else out of the box
      const gx = this.attackGoalX(teamId);
      for (const p of this.players) {
        if (p === taker) continue;
        if (p.role === ROLE.GK && p.team !== teamId) { p.pos.set(gx - Math.sign(gx) * 0.2, 0, 0); p.yaw = Math.atan2(0, -gx); continue; }
        if (Math.abs(p.pos.x - gx) < BOX_DEPTH + 2) p.pos.x = gx - Math.sign(gx) * (BOX_DEPTH + 2 + this.rng() * 4);
      }
    }
  }

  takerReady() { return this.restart && this.stateTime > 0.4; }

  // ------------------------------------------------------------- main step
  update(dt = SIM_DT) {
    this.tick = (this.tick || 0) + 1;
    this.time += dt;
    this.stateTime += dt;

    if (this.state === 'goal') {
      if (this.stateTime > 3.2) this.setupKickoff(this.kickoffTeam);
      this.stepPlayers(dt, true);
      this.ball.step(dt);
      return;
    }
    if (this.state === 'halftime') {
      if (this.stateTime > 3) {
        this.half = 2; this.clock = 0;
        for (const t of this.teams) t.attackDir *= -1;
        for (const p of this.players) p.stamina = Math.min(1, p.stamina + 0.4);
        this.setupKickoff(1);
      }
      return;
    }
    if (this.state === 'fulltime') { this.stepPlayers(dt, true); return; }

    if (this.state === 'play' || (this.state === 'restart' && this.restart.type !== 'kickoff')) {
      this.clock += dt;
      if (this.clock >= this.opts.halfSeconds && this.state === 'play') {
        this.emit('whistle', { long: true });
        if (this.half === 1) { this.state = 'halftime'; this.stateTime = 0; this.emit('toast', { text: 'HALF TIME' }); }
        else { this.state = 'fulltime'; this.stateTime = 0; this.emit('toast', { text: 'FULL TIME' }); this.emit('fulltime'); }
        return;
      }
    }

    for (const t of this.teams) thinkTeam(this, t, dt);

    if (this.ball.owner) this.stats[this.ball.owner.team].possession += dt;

    this.stepPlayers(dt, false);

    if (this.state === 'restart') {
      this.holdRestart(dt);
      return;
    }

    this.controlBall(dt);
    const ot = this.ball.owner ? this.ball.owner.team : null;
    if (ot !== null && ot !== this.lastOwnerTeam) this.teams[ot].wonAt = this.time;
    if (ot !== null) this.lastOwnerTeam = ot;
    if (this.tick % 600 === 0) for (const t of this.teams) if (t.id !== this.opts.humanTeam && this.opts.aiAdapts !== false) adaptAI(this, t);
    this.ball.step(dt);
    this.keeperSaves(dt);
    this.bodyDeflections();
    this.checkSlides();
    this.checkOutOfPlay();
    this.autoSwitch();
  }

  stepPlayers(dt, frozen) {
    for (const p of this.players) {
      if (frozen) { p.input.move.set(0, 0, 0); p.input.sprint = false; }
      const wasSliding = p.slide > 0;
      p.step(dt, this.ball.owner === p);
      if (wasSliding && p.slide <= 0) p.stun = 0.45;
    }
    // Player–player collisions
    const ps = this.players;
    for (let i = 0; i < ps.length; i++) {
      const a = ps[i];
      for (let j = i + 1; j < ps.length; j++) {
        const b = ps[j];
        const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
        const d2 = dx * dx + dz * dz;
        const min = PLAYER_R * 2;
        if (d2 < min * min && d2 > 1e-6) {
          const d = Math.sqrt(d2);
          const push = (min - d) / 2;
          const nx = dx / d, nz = dz / d;
          a.pos.x -= nx * push; a.pos.z -= nz * push;
          b.pos.x += nx * push; b.pos.z += nz * push;
          const rv = (b.vel.x - a.vel.x) * nx + (b.vel.z - a.vel.z) * nz;
          if (rv < 0) {
            a.vel.x += nx * rv * 0.5; a.vel.z += nz * rv * 0.5;
            b.vel.x -= nx * rv * 0.5; b.vel.z -= nz * rv * 0.5;
          }
        }
      }
    }
  }

  // Keep the ball dead while the restart is set up; keep opponents back.
  holdRestart(dt) {
    const r = this.restart;
    const b = this.ball;
    b.vel.set(0, 0, 0);
    b.spin.set(0, 0, 0);
    if (r.type === 'throw') b.pos.set(r.at.x, BALL_R, r.at.z);
    else b.pos.set(r.at.x, BALL_R, r.at.z);
    // Taker can only shuffle around the ball.
    const t = r.taker;
    tmpA.copy(t.pos).sub(r.at); tmpA.y = 0;
    const d = tmpA.lenXZ();
    if (d > 1.4) { tmpA.scale(1.4 / d); t.pos.set(r.at.x + tmpA.x, 0, r.at.z + tmpA.z); }
    if (r.type === 'throw' || r.type === 'corner' || r.type === 'goalkick') {
      // keep the taker on the pitch-side of the line
      t.pos.x = clamp(t.pos.x, -HALF_L - 1.2, HALF_L + 1.2);
      t.pos.z = clamp(t.pos.z, -HALF_W - 1.2, HALF_W + 1.2);
    }
    const minDist = r.type === 'throw' ? 2.5 : r.type === 'kickoff' ? CIRCLE_R : 9.15;
    for (const p of this.players) {
      if (p === t) continue;
      if (r.type === 'kickoff') {
        // everyone in own half
        const d2 = this.teams[p.team].attackDir;
        if (p.pos.x * d2 > -0.5) p.pos.x = -0.5 * d2;
        if (p.team !== r.team && Math.hypot(p.pos.x, p.pos.z) < CIRCLE_R) {
          const a = Math.atan2(p.pos.z, p.pos.x);
          p.pos.x = Math.cos(a) * CIRCLE_R; p.pos.z = Math.sin(a) * CIRCLE_R;
        }
        continue;
      }
      if (p.team === r.team) continue;
      const dd = p.pos.distXZ(r.at);
      if (dd < minDist && !(r.type === 'penalty' && p.role === ROLE.GK)) {
        const nx = (p.pos.x - r.at.x) / (dd || 1), nz = (p.pos.z - r.at.z) / (dd || 1);
        p.pos.x = r.at.x + nx * minDist; p.pos.z = r.at.z + nz * minDist;
      }
    }
    if (r.type === 'penalty') {
      const gk = this.teams[1 - r.team].players[0];
      const gx = this.attackGoalX(r.team);
      gk.pos.x = gx - Math.sign(gx) * 0.25;
    }
  }

  // ----------------------------------------------------------- ball control
  footPoint(p, out = new V3()) {
    const f = dirFromYaw(p.yaw, tmpB);
    return out.set(p.pos.x + f.x * 0.42, BALL_R, p.pos.z + f.z * 0.42);
  }

  controlBall(dt) {
    const b = this.ball;
    const o = b.owner;
    if (o) {
      if (o.holding) {
        // goalkeeper carrying the ball in hands
        const f = dirFromYaw(o.yaw, tmpA);
        b.pos.set(o.pos.x + f.x * 0.35, 1.05 + o.pos.y, o.pos.z + f.z * 0.35);
        b.vel.copy(o.vel); b.vel.y = 0;
        b.spin.set(0, 0, 0);
        o.ai.hold = (o.ai.hold || 0) + dt;
        // keepers must stay in their box with the ball
        const gx = this.goalX(o.team);
        if (Math.abs(o.pos.x - gx) > BOX_DEPTH - 0.5) o.pos.x = gx + Math.sign(-gx) * (BOX_DEPTH - 0.5);
        return;
      }
      if (o.stun > 0 || o.slide > 0 || o.dive > 0) { b.owner = null; return; }
      const sp = o.vel.lenXZ();
      const close = o.input.closeControl;
      let offset = close ? 0.45 : 0.55 + sp * 0.06 + (o.input.sprint && sp > 6 ? 0.45 : 0);
      const f = dirFromYaw(o.yaw, tmpA);
      // A human strafing in first person keeps the ball between their feet and
      // the movement direction, so blend facing and velocity.
      if (sp > 1) {
        const vx = o.vel.x / sp, vz = o.vel.z / sp;
        const w = o.isHuman ? 0.45 : 0.6;
        f.x = f.x * (1 - w) + vx * w; f.z = f.z * (1 - w) + vz * w;
        f.normalizeXZ();
      }
      const tx = o.pos.x + f.x * offset, tz = o.pos.z + f.z * offset;
      const k = close ? 14 : 9 + 3 * o.attrs.dribble;
      const dvx = o.vel.x + (tx - b.pos.x) * k;
      const dvz = o.vel.z + (tz - b.pos.z) * k;
      const s = clamp(dt * (close ? 30 : 16 + 8 * o.attrs.dribble), 0, 1);
      b.vel.x += (dvx - b.vel.x) * s;
      b.vel.z += (dvz - b.vel.z) * s;
      if (b.pos.y < BALL_R + 0.05) b.vel.y = Math.min(b.vel.y, 0);
      b.spin.scale(0.9);
      if (b.pos.distXZ(o.pos) > 2.4) { b.owner = null; }

      // Opponents standing in the ball's path can nick it.
      for (const p of this.opponents(o.team)) {
        if (p.noTouch > 0 || p.stun > 0 || p.role === ROLE.GK && p.holding) continue;
        const d = p.pos.distXZ(b.pos);
        if (d < 0.75) {
          const chance = dt * 2.2 * clamp(0.55 + p.attrs.defend - o.attrs.dribble * 0.7 - (close ? 0.25 : 0), 0.08, 1.2);
          if (this.rng() < chance) {
            this.looseBall(p, 0.5);
            break;
          }
        }
      }
      return;
    }

    // Loose ball: who gets it?
    let best = null, bestD = 1e9;
    for (const p of this.players) {
      if (p.noTouch > 0 || p.stun > 0 || p.slide > 0 || p.dive > 0) continue;
      const d = p.pos.distXZ(b.pos);
      const reachY = 0.75 + (p.role === ROLE.GK && this.inOwnBox(p) ? 1.8 : 0.6) + p.pos.y;
      if (d < 0.9 && b.pos.y < reachY) {
        const score = d + (this.rng() - 0.5) * 0.35;
        if (score < bestD) { bestD = score; best = p; }
      }
    }
    if (!best) return;
    this.receive(best);
  }

  inOwnBox(p, pos = p.pos) {
    const gx = this.goalX(p.team);
    return Math.abs(pos.x - gx) < BOX_DEPTH && Math.abs(pos.z) < BOX_W / 2;
  }

  // First touch.
  receive(p) {
    const b = this.ball;
    if (this.checkOffside(p)) return;
    this.touch(p);
    // Goalkeeper catching inside his box.
    if (p.role === ROLE.GK && this.inOwnBox(p) && !(this.lastKick.player && this.lastKick.player.team === p.team && this.lastKick.kind === 'pass' && this.time - this.lastKick.time < 3)) {
      b.owner = p; p.holding = true; p.ai.hold = 0;
      this.emit('catch', { player: p });
      return;
    }
    const rel = tmpA.copy(b.vel).sub(p.vel).len();
    const control = p.attrs.dribble;
    if (rel > 17 + 8 * control) {
      // Too hot to handle: it ricochets off.
      tmpB.copy(b.pos).sub(p.pos); tmpB.y = 0; tmpB.normalize();
      const vn = b.vel.dot(tmpB);
      if (vn < 0) b.vel.addScaled(tmpB, -1.4 * vn);
      b.vel.scale(0.45);
      p.noTouch = 0.35;
      this.emit('deflect', { player: p });
      return;
    }
    b.owner = p;
    if (this.passTarget === p) this.passTarget = null;
    // Heavy touch: a fast ball may get away a little.
    if (rel > 9 && this.rng() > control) {
      const f = dirFromYaw(p.yaw, tmpB);
      b.owner = null;
      b.vel.set(p.vel.x + f.x * (2.5 + rel * 0.15), 0.6, p.vel.z + f.z * (2.5 + rel * 0.15));
      p.noTouch = 0.25;
    } else {
      b.vel.y = Math.min(b.vel.y, 0) * 0.2;
    }
    this.emit('touch', { player: p, strength: rel });
  }

  touch(p) {
    this.ball.lastTouch = p;
  }

  looseBall(tackler, strength) {
    const b = this.ball;
    const o = b.owner;
    b.owner = null;
    tmpA.copy(b.pos).sub(tackler.pos); tmpA.y = 0; tmpA.normalize();
    b.vel.set(tmpA.x * (3 + strength * 4) + (this.rng() - 0.5) * 2, 0.4, tmpA.z * (3 + strength * 4) + (this.rng() - 0.5) * 2);
    if (o) { o.noTouch = 0.45; o.stun = Math.max(o.stun, 0.25); }
    this.touch(tackler);
    tackler.noTouch = 0.12;
    this.emit('tackle', { player: tackler });
  }

  // ---------------------------------------------------------------- offside
  // When a pass is played, flag attackers ahead of both the ball and the
  // second-last defender in the opponent half.
  snapshotOffside(kicker) {
    this.offsideFlags.clear();
    const dir = this.teams[kicker.team].attackDir;
    const opp = this.opponents(kicker.team).map((p) => p.pos.x * dir).sort((a, b) => b - a);
    const line = Math.max(opp[1], 0);
    const ballX = this.ball.pos.x * dir;
    for (const p of this.teams[kicker.team].players) {
      if (p === kicker) continue;
      const x = p.pos.x * dir;
      if (x > line + 0.3 && x > ballX + 0.3) this.offsideFlags.add(p);
    }
  }

  checkOffside(p) {
    if (this.offsideFlags.size === 0) return false;
    const lt = this.ball.lastTouch;
    if (lt && lt.team !== p.team) { this.offsideFlags.clear(); return false; }
    if (this.offsideFlags.has(p)) {
      this.offsideFlags.clear();
      this.emit('whistle', {});
      this.emit('toast', { text: 'OFFSIDE' });
      this.beginRestart('freekick', 1 - p.team, new V3(p.pos.x, 0, clamp(p.pos.z, -HALF_W + 1, HALF_W - 1)));
      return true;
    }
    this.offsideFlags.clear();
    return false;
  }

  // ------------------------------------------------------------------ kicks
  canReach(p) {
    const b = this.ball;
    if (b.owner === p) return 'foot';
    if (b.owner && b.owner !== p) return null;
    if (p.stun > 0 || p.dive > 0) return null;
    const d = p.pos.distXZ(b.pos);
    if (d < 1.2 && b.pos.y < 1.0 + p.pos.y) return 'foot';
    if (d < 0.95 && b.pos.y >= 1.0 + p.pos.y && b.pos.y < HEAD_H + 0.4 + p.pos.y) return 'head';
    return null;
  }

  /**
   * Execute a kick. spec: { kind: 'shot'|'pass'|'lob'|'clear', power 0..1,
   *   target: V3 (aim point), receiver?: Player, curl: -1..1 }
   * Returns true if the ball was struck.
   */
  kick(p, spec) {
    const isRestart = this.state === 'restart';
    if (isRestart) {
      if (this.restart.taker !== p || !this.takerReady()) return false;
    }
    const reach = isRestart ? 'foot' : this.canReach(p);
    if (!reach) return false;
    if (!isRestart && this.checkOffside(p)) return false;
    const b = this.ball;
    if (p.holding) { p.holding = false; b.pos.y = 1.0; }
    const a = p.attrs;
    const power = clamp(spec.power ?? 0.6, 0, 1);
    const curl = clamp(spec.curl || 0, -1, 1);
    const from = b.pos;
    const target = spec.target.clone();
    const dx = target.x - from.x, dz = target.z - from.z;
    let dist = Math.hypot(dx, dz) || 1;
    let hx = dx / dist, hz = dz / dist;
    const kind = isRestart && this.restart.type === 'throw' ? 'throw' : spec.kind;
    const header = reach === 'head';
    const sprinting = p.input.sprint && p.vel.lenXZ() > 6;
    const volley = !header && b.pos.y > 0.35 && b.owner !== p;

    let speed, elev, spin = new V3();
    // Accuracy model: base skill error, overpowering, sprinting, volleys.
    const skill = kind === 'shot' ? a.shot : a.pass;
    let err = (0.012 + (1 - skill) * 0.05) * (1 + (sprinting ? 0.6 : 0) + (volley ? 0.8 : 0) + (header ? 0.5 : 0));
    let elevBias = 0;

    if (header) {
      speed = 7 + 11 * power;
      elev = solveElevation(from, target, speed);
      if (elev === null) elev = 0.35;
      elev = Math.min(elev, 0.45);
    } else if (kind === 'shot') {
      speed = (11 + 22 * power) * (0.85 + 0.15 * a.shot);
      err *= 1 + Math.max(0, power - 0.82) * 5;
      elevBias = Math.max(0, power - 0.88) * 0.25 * (1.2 - a.shot);
      const right = new V3(-hz, 0, hx); // +90deg yaw = player's right
      spin.copy(right).scale(-power * 25); // topspin (dips)
      spin.y = -curl * 55;
      elev = solveElevation(from, target, speed, spin);
      if (elev === null) elev = 0.6;
      if (curl) {
        // Compensate yaw a little so curl bends back toward the aim point.
        const bend = curl * 0.02 * Math.min(dist, 30) / 30;
        const ang = Math.atan2(hz, hx) - bend * 3;
        hx = Math.cos(ang); hz = Math.sin(ang);
      }
    } else if (kind === 'pass') {
      if (spec.receiver) {
        const r = spec.receiver;
        const lead = dist / 15;
        target.set(r.pos.x + r.vel.x * lead * 0.9, 0, r.pos.z + r.vel.z * lead * 0.9);
        dist = Math.hypot(target.x - from.x, target.z - from.z) || 1;
        hx = (target.x - from.x) / dist; hz = (target.z - from.z) / dist;
      }
      const arrive = 3 + 9 * power;
      speed = Math.min(30, Math.sqrt(arrive * arrive + 2 * (BALL_ROLL_DECEL + 0.6) * dist) * 1.04);
      if (!spec.receiver) speed = 7 + 18 * power;
      elev = from.y > 0.3 ? -0.05 : 0.02;
      spin.y = -curl * 20;
    } else {
      // lob / cross / clearance / throw: lofted ball that lands on target
      if (spec.receiver) {
        const r = spec.receiver;
        const lead = 0.9 + dist / 25;
        target.set(r.pos.x + r.vel.x * lead, 0, r.pos.z + r.vel.z * lead);
        dist = Math.hypot(target.x - from.x, target.z - from.z) || 1;
        hx = (target.x - from.x) / dist; hz = (target.z - from.z) / dist;
      }
      elev = kind === 'throw' ? 0.5 : kind === 'clear' ? 0.75 : 0.42 + 0.2 * (1 - power);
      // Range equation with drag fudge
      speed = Math.sqrt((G * dist) / Math.sin(2 * elev)) * (1 + 0.0055 * dist);
      if (kind === 'throw') { speed = Math.min(speed, 15); b.pos.y = 2.0; }
      speed = Math.min(speed, 32);
      const right = new V3(-hz, 0, hx);
      spin.copy(right).scale(8); // backspin, lets it hang
      spin.y = -curl * 30;
      err *= 1.2;
    }

    // Apply error
    const yaw = Math.atan2(hz, hx) + (this.rng() - 0.5) * 2 * err;
    elev = elev + (this.rng() - 0.5) * 2 * err * 0.7 + elevBias;
    const ce = Math.cos(elev);
    b.vel.set(Math.cos(yaw) * ce * speed, Math.sin(elev) * speed, Math.sin(yaw) * ce * speed);
    b.spin.copy(spin);
    b.owner = null;
    if (b.pos.y < BALL_R) b.pos.y = BALL_R;

    p.noTouch = 0.28;
    p.kickAnim = 1;
    p.kickSide = this.rng() < 0.75 ? 1 : -1;
    this.touch(p);
    this.snapshotOffside(p);
    this.lastKick = { time: this.time, player: p, kind: header ? 'header' : kind, speed };
    this.passTarget = spec.receiver || null;
    if (kind === 'shot') {
      this.stats[p.team].shots++;
      this.emit('shot', { player: p, speed });
    } else if (spec.receiver) this.stats[p.team].passes++;
    this.emit('kick', { player: p, strength: speed, kind });

    if (isRestart) {
      this.state = 'play';
      this.stateTime = 0;
      this.restart = null;
    }
    // In team mode, control follows the pass.
    if (p.isHuman && spec.receiver && !this.opts.playerLock && spec.receiver.role !== ROLE.GK) this.setHuman(spec.receiver);
    return true;
  }

  // Standing tackle (or poke at a loose ball).
  tackle(p) {
    if (p.tackleCd > 0 || p.stun > 0 || p.slide > 0) return false;
    p.tackleCd = 0.9;
    p.kickAnim = 0.8;
    const b = this.ball;
    const o = b.owner;
    const d = p.pos.distXZ(b.pos);
    if (!o) {
      if (d < 1.4 && b.pos.y < 0.8) { this.looseBall(p, 0.6); return true; }
      return false;
    }
    if (o.team === p.team || o.holding) return false;
    if (d > 1.6) return false;
    // Approaching from behind is harder and riskier.
    const of = dirFromYaw(o.yaw, tmpA);
    tmpB.copy(p.pos).sub(o.pos); tmpB.y = 0; tmpB.normalize();
    const fromBehind = of.dot(tmpB) < -0.4;
    const chance = clamp(0.5 + 0.55 * (p.attrs.defend - o.attrs.dribble) - (fromBehind ? 0.2 : 0) - (o.input.closeControl ? 0.12 : 0) - (d - 0.8) * 0.3, 0.12, 0.9);
    if (this.rng() < chance) {
      if (this.rng() < 0.45) { b.owner = p; this.touch(p); o.stun = 0.4; o.noTouch = 0.5; this.emit('tackle', { player: p }); }
      else this.looseBall(p, 0.7);
      return true;
    }
    p.stun = 0.45;
    if (fromBehind && this.rng() < 0.3) this.foul(p, o);
    return false;
  }

  slideTackle(p) {
    if (!p.startSlide()) return false;
    p.ai.slideTouched = false;
    p.ai.slideFouled = false;
    return true;
  }

  checkSlides() {
    const b = this.ball;
    for (const p of this.players) {
      if (p.slide <= 0) continue;
      const f = dirFromYaw(p.yaw, tmpA);
      const fx = p.pos.x + f.x * 0.7, fz = p.pos.z + f.z * 0.7;
      if (!p.ai.slideTouched && b.pos.y < 0.6 && Math.hypot(b.pos.x - fx, b.pos.z - fz) < 0.95 && !(b.owner && b.owner.holding)) {
        p.ai.slideTouched = true;
        const o = b.owner;
        b.owner = null;
        b.vel.set(f.x * 7 + (this.rng() - 0.5) * 4, 0.8, f.z * 7 + (this.rng() - 0.5) * 4);
        this.touch(p);
        if (o && o.team !== p.team) { o.stun = 0.7; o.noTouch = 0.6; }
        this.emit('tackle', { player: p, slide: true });
      }
      if (p.ai.slideTouched || p.ai.slideFouled) continue;
      for (const q of this.opponents(p.team)) {
        if (Math.hypot(q.pos.x - fx, q.pos.z - fz) < 0.75 && q.stun <= 0) {
          p.ai.slideFouled = true;
          q.stun = 1.1;
          this.foul(p, q);
          return;
        }
      }
    }
  }

  foul(offender, victim) {
    if (this.state !== 'play') return;
    this.emit('whistle', {});
    const at = victim.pos.clone();
    at.z = clamp(at.z, -HALF_W + 0.5, HALF_W + -0.5);
    at.x = clamp(at.x, -HALF_L + 0.5, HALF_L - 0.5);
    if (this.inOwnBox(offender, at)) {
      const gx = this.goalX(offender.team);
      this.emit('toast', { text: 'PENALTY!' });
      this.beginRestart('penalty', victim.team, new V3(gx - Math.sign(gx) * PEN_SPOT, 0, 0));
    } else {
      this.emit('toast', { text: 'FOUL' });
      this.beginRestart('freekick', victim.team, at);
    }
  }

  // ------------------------------------------------------------ goalkeeping
  keeperSaves() {
    const b = this.ball;
    if (b.owner) return;
    const spd = b.vel.len();
    for (const t of this.teams) {
      const gk = t.players[0];
      if (gk.stun > 0 || (gk.ai.saveCd && this.time < gk.ai.saveCd)) continue;
      if (!this.inOwnBox(gk)) continue;
      if (this.lastKick.player && this.lastKick.player.team === gk.team && this.time - this.lastKick.time < 2) continue;
      // Body/hands volume
      const cx = gk.pos.x, cz = gk.pos.z;
      const diving = gk.dive > 0;
      const reachH = diving ? 1.45 : 0.85;
      const top = diving ? 2.2 : 2.45 + gk.pos.y;
      const dh = Math.hypot(b.pos.x - cx, b.pos.z - cz);
      if (dh < reachH && b.pos.y < top && spd > 3) {
        gk.ai.saveCd = this.time + 0.5;
        const skill = gk.attrs.keeper;
        const pSave = clamp(skill * 1.1 - Math.max(0, spd - 14) * 0.02 - (diving ? 0.1 : 0) + (dh < 0.5 ? 0.15 : 0), 0.1, 0.97);
        if (this.rng() < pSave) {
          this.touch(gk);
          const catchable = spd < 12 + 10 * skill && dh < 1.0 && this.rng() < 0.4 + skill * 0.6;
          if (catchable) {
            b.owner = gk; gk.holding = true; gk.ai.hold = 0;
            this.emit('save', { player: gk, caught: true });
          } else {
            // Parry away from goal.
            const out = Math.sign(-this.goalX(gk.team));
            b.vel.set(out * (3 + spd * 0.25), 1.5 + this.rng() * 3, (Math.sign(b.pos.z - cz) || 1) * (2 + this.rng() * spd * 0.3));
            b.spin.set(0, 0, 0);
            this.emit('save', { player: gk, caught: false });
          }
          if (this.lastKick.kind === 'shot' && this.lastKick.player && this.lastKick.player.team !== gk.team) this.stats[1 - gk.team].onTarget++;
        }
      }
    }
  }

  // Ball bouncing off bodies (chests, backs, legs) when not collected.
  bodyDeflections() {
    const b = this.ball;
    if (b.owner) return;
    for (const p of this.players) {
      if (b.lastTouch === p && p.noTouch > 0) continue;
      if (b.pos.y > 1.85 + p.pos.y) continue;
      const dx = b.pos.x - p.pos.x, dz = b.pos.z - p.pos.z;
      const d = Math.hypot(dx, dz);
      const min = PLAYER_R + BALL_R - 0.08;
      if (d < min && d > 1e-4) {
        const nx = dx / d, nz = dz / d;
        b.pos.x = p.pos.x + nx * min; b.pos.z = p.pos.z + nz * min;
        const rvx = b.vel.x - p.vel.x, rvz = b.vel.z - p.vel.z;
        const vn = rvx * nx + rvz * nz;
        if (vn < 0) {
          b.vel.x -= 1.35 * vn * nx; b.vel.z -= 1.35 * vn * nz;
          b.vel.x *= 0.7; b.vel.z *= 0.7;
          if (!this.checkOffside(p)) this.touch(p);
          this.emit('deflect', { player: p });
        }
      }
    }
  }

  // ------------------------------------------------------------ out of play
  checkOutOfPlay() {
    if (this.state !== 'play') return;
    const b = this.ball;
    const p = b.pos;
    const last = b.lastTouch;
    const lastTeam = last ? last.team : 0;
    if (Math.abs(p.x) > HALF_L + BALL_R) {
      const s = Math.sign(p.x);
      // Defending team at this end
      const def = this.teams.find((t) => t.attackDir === -s).id;
      const crossedZ = Math.abs(b.prev.z) < GOAL_W / 2 && Math.abs(p.z) < GOAL_W / 2 + 0.3;
      if (Math.abs(p.z) < GOAL_W / 2 && p.y < GOAL_H && crossedZ) {
        this.scoreGoal(1 - def);
        return;
      }
      if (b.owner && b.owner.holding) return;
      this.emit('whistle', {});
      if (lastTeam === def) {
        this.beginRestart('corner', 1 - def, new V3(s * (HALF_L - 0.3), 0, Math.sign(p.z || 1) * (HALF_W - 0.3)));
      } else {
        this.beginRestart('goalkick', def, new V3(s * (HALF_L - 5.5), 0, Math.sign(p.z || 1) * 5));
      }
      return;
    }
    if (Math.abs(p.z) > HALF_W + BALL_R) {
      this.emit('whistle', {});
      this.beginRestart('throw', 1 - lastTeam, new V3(clamp(p.x, -HALF_L + 1, HALF_L - 1), 0, Math.sign(p.z) * (HALF_W - 0.2)));
    }
  }

  scoreGoal(teamId) {
    const t = this.teams[teamId];
    t.score++;
    this.state = 'goal';
    this.stateTime = 0;
    const scorer = this.ball.lastTouch && this.ball.lastTouch.team === teamId ? this.ball.lastTouch : null;
    if (this.lastKick.kind === 'shot' && this.lastKick.player && this.lastKick.player.team === teamId) this.stats[teamId].onTarget++;
    for (const p of t.players) p.celebrate = 3;
    this.kickoffTeam = 1 - teamId;
    this.emit('goal', { team: teamId, scorer, own: !scorer });
  }

  // ----------------------------------------------------------- human helpers
  autoSwitch() {
    if (!this.human || this.opts.playerLock || !this.opts.autoSwitch) return;
    const b = this.ball;
    const hTeam = this.human.team;
    // Pick up a loose ball with the closest teammate, or defend with the
    // player best placed when the opponent has it.
    if (b.owner && b.owner.team === hTeam && b.owner !== this.human && b.owner.role !== ROLE.GK) {
      this.setHuman(b.owner);
      return;
    }
    if (b.owner && b.owner.team === hTeam) return;
    if (this.time - (this.lastSwitch || 0) < 1.5) return;
    if (this.passTarget && this.passTarget.team === hTeam) return;
    const dHuman = this.human.pos.distXZ(b.pos);
    if (dHuman < 14) return;
    let best = null, bd = dHuman - 8;
    for (const p of this.teams[hTeam].players) {
      if (p.role === ROLE.GK) continue;
      const d = p.pos.distXZ(b.pos);
      if (d < bd) { bd = d; best = p; }
    }
    if (best) { this.setHuman(best); this.lastSwitch = this.time; }
  }

  // Teammate nearest ball (excluding current)
  switchToBest() {
    if (!this.human || this.opts.playerLock) return;
    const b = this.ball;
    let best = null, bd = 1e9;
    for (const p of this.teams[this.human.team].players) {
      if (p === this.human || p.role === ROLE.GK) continue;
      // prefer players goal-side of the ball when defending
      const d = p.pos.distXZ(b.pos);
      if (d < bd) { bd = d; best = p; }
    }
    if (best) { this.setHuman(best); this.lastSwitch = this.time; }
  }

  // Assisted pass target for a direction (unit XZ vector).
  findPassTarget(p, dir, maxAngle = 0.6) {
    let best = null, bs = -1e9;
    for (const m of this.teams[p.team].players) {
      if (m === p) continue;
      const dx = m.pos.x - p.pos.x, dz = m.pos.z - p.pos.z;
      const d = Math.hypot(dx, dz);
      if (d < 2 || d > 60) continue;
      const cos = (dx * dir.x + dz * dir.z) / d;
      const ang = Math.acos(clamp(cos, -1, 1));
      if (ang > maxAngle) continue;
      const s = -ang * 3 - d * 0.02;
      if (s > bs) { bs = s; best = m; }
    }
    return best;
  }

  // Change a team's game plan (pre-match or on the fly).
  setTactics(teamId, patch) {
    const t = this.teams[teamId];
    const before = t.tactics.formation;
    Object.assign(t.tactics, patch);
    if (t.tactics.formation !== before) applyFormation(t);
    if (patch.mentality !== undefined) this.emit('tactics', { team: teamId, text: MENTALITY.find((m) => m.key === t.tactics.mentality).label });
    else this.emit('tactics', { team: teamId, text: 'Tactics updated' });
  }

  requestPass(p) {
    this.passRequest = { player: p, time: this.time };
    this.emit('call', { player: p });
  }

  get minute() {
    const m = Math.floor((this.clock / this.opts.halfSeconds) * 45) + (this.half === 2 ? 45 : 0);
    return Math.min(m, this.half === 2 ? 90 : 45);
  }

  drainEvents() { const e = this.events; this.events = []; return e; }
}
