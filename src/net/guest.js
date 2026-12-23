// The friend's copy of the match. It looks and answers like a Match, so the
// controls, the camera and the menus don't know the difference, but nothing is
// decided here: your own player moves at once, everyone else and the ball
// follow what the host says, and what you do is sent there.
import { Match } from '../sim/match.js';
import { Ball } from '../sim/ball.js';
import { strideRate } from '../sim/player.js';
import { V3, angleDiff } from '../sim/vec.js';
import { G } from '../sim/constants.js';
import { squadNames } from '../sim/teams.js';
import { readSnapshot, other, unpack, cleanPlan, num } from './wire.js';

const FROZEN = ['goal', 'var', 'halftime', 'fulltime'];
const STATES = ['kickoff', 'play', 'dead', 'restart', ...FROZEN];
// Events that are about a player, or a team.
const BY = new Set(['kick', 'spill', 'ankles', 'tackle', 'shot', 'miss', 'save']), OF = new Set(['goal', 'restart', 'card', 'injury', 'squad', 'disallowed']);
const TIMERS = ['slide', 'dive', 'stun', 'trip', 'kickAnim', 'celebrate'];
const FAR = 2.5; // metres: put back in place, not smoothed over
const clock = () => performance.now() / 1000;

export class Replica extends Match {
  /** flip: you are the host's opponent, and see the pitch from the other side: your team is always team 0. stranger: you don't know the host. */
  constructor(opts, link, { flip, game, stranger = false }) {
    super({ ...opts, humanTeam: 0 });
    Object.assign(this, { link, flip, game, stranger, seq: 0, past: [], kicked: -9, trip: 0, lead: 0, snapAt: -1, quiet: -1, ghost: new Ball(), shift: new V3(), ballShift: new V3() });
    this.byId = new Map(this.players.map((p) => [p.id, p]));
    for (const p of this.players) { p.shift = new V3(); p.toYaw = p.yaw; }
    this.names = this.teams.map((t) => squadNames(t.club.id));
    this.setHuman(null);
    this.events = [];
  }

  // -------------------------------------------------------------- from the host
  find(n) { return this.byId.get(other(n, this.flip)) || null; }
  side(team) { return team === null || team === undefined ? team : this.flip ? 1 - team : team; }

  /** Players can be renamed. A stranger's names for them don't show here: yours do. */
  known(name) { return !this.stranger || !name || this.names.some((list) => list.includes(name)) ? name : 'A player'; }

  /** True if the squads or the plan are not what they were. */
  tick_(msg) {
    if (msg.g !== this.game) return false;
    if (msg.roster) this.squads(msg.roster);
    if (msg.meta) this.setMeta(msg.meta, msg.since);
    for (const e of msg.events || []) {
      const v = unpack(e, (n) => this.find(n));
      for (const k of ['team']) if (k in v) v[k] = this.side(v[k]);
      if ((BY.has(v.type) && !v.player) || (v.type === 'ankles' && !v.by) || (OF.has(v.type) && v.team !== 0 && v.team !== 1)) continue; // nobody who is here
      if (this.stranger && v.name) { const t = this.teams[v.team]; v.name = [...(t?.players || []), ...(t?.bench || []), ...(t?.off || [])].find((p) => p.number === v.number)?.name || this.known(v.name); }
      if (v.type === 'squad') { v.on = this.known(v.on); v.off = this.known(v.off); }
      if (v.type === 'var') v.text = String(v.text ?? '');
      if (this.flip && Number.isFinite(v.line)) v.line = -v.line;
      if (this.flip && Number.isFinite(v.yaw)) v.yaw += Math.PI;
      if (v.type === 'squad') { v.changed = []; delete v.gone; if (!v.on) continue; } // who is who has been seen to
      if (v.type === 'card') v.mine = v.friends;
      if (v.type === 'kick' && v.player === this.human && this.time - this.kicked < 1) continue; // you heard it already
      if (v.type === 'restart' && this.human && Number.isFinite(v.yaw)) this.human.yaw = v.yaw;
      if (v.type === 'placed' && v.player) v.player.yaw = v.player.toYaw = v.yaw;
      if (v.stats) this.stats = this.flip ? [v.stats[1], v.stats[0]] : v.stats;
      if (v.type !== 'var') v.time = this.time;
      this.events.push(v);
    }
    return !!msg.roster;
  }

  squads(list) {
    for (const team of this.teams) {
      const from = list[this.side(team.id)], names = this.names[team.id];
      const person = (q) => ({ name: names[q.squad] || '', number: q.number, squad: q.squad, natural: q.natural, attrs: Object.fromEntries(Object.entries(q.attrs).map(([k, v]) => [k, v === null ? v : num(v, 0, 2)])), fit: num(q.fit, 0, 1, 1), yellow: q.yellow, goals: q.goals, hurt: q.hurt, ...(q.red && { red: q.red }) });
      Object.assign(team.tactics, cleanPlan(from.tactics));
      team.subs = from.subs;
      team.bench = from.bench.map(person); team.off = from.off.map(person);
      const changed = [], here = [];
      for (const q of from.players) {
        const p = this.byId.get(other(q.id, this.flip));
        if (!p) continue;
        const is = person(q);
        if (p.name !== is.name || p.role !== q.role) changed.push(p);
        Object.assign(p, is, { index: q.index, role: q.role, home: { x: q.home[0], z: q.home[1] } });
        here.push(p);
      }
      const gone = team.players.filter((p) => !here.includes(p));
      team.players = here;
      for (const p of gone) this.players.splice(this.players.indexOf(p), 1);
      if (changed.length) this.emit('squad', { team: team.id, changed });
      for (const p of gone) this.emit('squad', { team: team.id, changed: [], gone: p });
    }
  }

  setMeta(m, since) {
    if (m.state !== this.state || !!m.restart !== !!this.restart) this.stateTime = since;
    this.state = STATES.includes(m.state) ? m.state : 'play'; this.half = m.half; this.added = m.added; this.golden = m.golden;
    for (const t of this.teams) { t.score = m.scores[this.side(t.id)]; t.attackDir = m.dirs[this.side(t.id)] * (this.flip ? -1 : 1); }
    const r = m.restart, s = this.flip ? -1 : 1, taker = r && this.find(r.taker);
    this.restart = taker ? { type: r.type, team: this.side(r.team), at: new V3(r.at[0] * s, 0, r.at[1] * s), taker } : null;
    if ((r || this.state === 'restart') && !taker) this.state = 'play';
    this.passTarget = this.find(m.target); this.lastOwnerTeam = this.side(m.last);
    this.ball.lastTouch = this.find(m.touch);
    this.lastKick = { ...m.kick, player: this.find(m.kick.player), shot: m.kick.kind === 'shot' };
    this.them = this.find(m.them);
    // The same goal stays the same object: its pictures are kept by it.
    for (const k of ['goals', 'cards']) {
      const key = (e) => JSON.stringify([e.team, e.name, e.when, e.color, e.index]);
      this[k] = m[k].map((e) => { const team = this.side(e.team), now = { ...e, team, name: (this.stranger && this.names[team]?.[e.index]) || this.known(e.name), ...(e.assist && { assist: this.known(e.assist) }) }; return this[k].find((o) => key(o) === key(now)) || now; });
    }
    const you = this.find(m.you);
    if (you !== this.human) { this.past = []; this.shift.set(0, 0, 0); this.setHuman(you); }
  }

  /** Where everyone was a moment ago. */
  snapshot(buf) {
    const s = readSnapshot(buf, this.flip);
    if (!s || s.game !== this.game || s.time < this.snapAt || (s.time === this.snapAt && s.ack === this.acked)) return;
    this.snapAt = s.time; this.acked = s.ack;
    const now = clock(), at = this.past.findIndex((h) => h.seq === s.ack), then = at >= 0 ? this.past[at] : null;
    if (then) { this.trip += (Math.min(0.5, now - then.at) - this.trip) * (this.trip ? 0.1 : 1); this.past.splice(0, at); }
    const off = s.time - this.time;
    this.time = Math.abs(off) > 0.25 ? s.time : this.time + off * 0.1;
    this.clock = s.clock;
    // The ball and the others are shown where they will be by the time what you do gets there.
    this.lead = this.state === 'play' ? Math.min(0.15, this.trip) : 0;
    const quiet = s.ack < this.quiet && now < this.quietUntil; // it doesn't know yet what you just did
    const me = this.auto ? null : this.human;
    for (const q of s.players) {
      const p = this.byId.get(q.id);
      if (!p) continue;
      p.stamina = q.stamina; p.watch = q.watch; p.cheer = q.cheer;
      if (p === me) {
        if (!quiet) {
          for (const k of TIMERS) p[k] = q[k];
          p.kickKind = q.kickKind; p.kickSide = q.kickSide; p.holding = q.holding; p.diveDir.set(q.dx, q.dy, q.dz);
          if (Math.abs(q.y - p.pos.y) > 0.3 || q.y === 0) { if (q.y > 0 || p.pos.y < 0.3) { p.pos.y = q.y; p.jumpV = q.jumpV; } }
          if (q.stun > 0 || q.slide > 0) p.vel.set(q.vx, 0, q.vz);
        }
        // How far off was I back then?
        const ex = q.x - (then ? then.x : p.pos.x), ez = q.z - (then ? then.z : p.pos.z), e = Math.hypot(ex, ez), k = e > FAR ? 1 : 0.4;
        if (e < 0.02 || (!then && e < FAR)) continue;
        if (k === 1) { p.pos.x += ex; p.pos.z += ez; this.shift.set(0, 0, 0); p.yaw = q.yaw; } else { this.shift.x += ex * k; this.shift.z += ez * k; }
        for (const h of this.past) { h.x += ex * k; h.z += ez * k; }
        continue;
      }
      for (const k of TIMERS) p[k] = q[k];
      p.kickKind = q.kickKind; p.kickSide = q.kickSide; p.holding = q.holding; p.jumpV = q.jumpV; p.pos.y = q.y;
      p.vel.set(q.vx, 0, q.vz); p.diveDir.set(q.dx, q.dy, q.dz); p.toYaw = q.yaw;
      p.shift.set(q.x + q.vx * this.lead - p.pos.x, 0, q.z + q.vz * this.lead - p.pos.z);
      if (p.shift.lenXZ() > FAR) { p.pos.x += p.shift.x; p.pos.z += p.shift.z; p.shift.set(0, 0, 0); p.yaw = q.yaw; }
    }
    if (quiet) return;
    const b = this.ball, g = this.ghost, q = s.ball, up = this.byId.get(s.flick);
    b.owner = this.byId.get(s.owner) || null;
    this.flick = up ? (this.flick?.p === up ? this.flick : { p: up, time: this.time }) : null;
    if (b.owner) { this.ballShift.set(0, 0, 0); if (Math.hypot(q.x - b.pos.x, q.z - b.pos.z) > 4) b.pos.set(q.x, q.y, q.z); return; }
    g.pos.set(q.x, q.y, q.z); g.prev.copy(g.pos); g.vel.set(q.vx, q.vy, q.vz); g.spin.set(q.sx, q.sy, q.sz);
    for (let t = 0; t < this.lead; t += 1 / 120) g.step(1 / 120);
    g.events.length = 0;
    b.vel.copy(g.vel); b.spin.copy(g.spin);
    this.ballShift.copy(g.pos).sub(b.pos);
    if (this.ballShift.len() > 4) { b.pos.copy(g.pos); this.ballShift.set(0, 0, 0); }
  }

  // -------------------------------------------------------- between two of those
  update(dt) {
    this.tick = (this.tick || 0) + 1;
    this.time += dt; this.stateTime += dt;
    if (this.state === 'play') this.clock += dt;
    const frozen = FROZEN.includes(this.state), b = this.ball, me = this.auto ? null : this.human, k = 1 - Math.exp(-dt * 18);
    for (const p of this.players) {
      p.from.copy(p.pos);
      if (p === me) {
        if (frozen) { p.input.move.set(0, 0, 0); p.input.sprint = false; }
        p.step(dt, b.owner === p);
        p.pos.x += this.shift.x * k; p.pos.z += this.shift.z * k; this.shift.scale(1 - k);
      } else this.coast(p, dt, k);
    }
    if (this.state === 'restart' && this.restart) { this.holdRestart(dt); return; }
    if (this.state !== 'play') { this.rollOn(dt); this.nudge(k); return; }
    if (b.owner?.holding === true) { this.controlBall(dt); return; }
    if (b.owner) { this.carryBall(b.owner, dt); b.step(dt); return; }
    this.flicked(dt);
    b.step(dt);
    this.nudge(k);
  }
  /** The ball, a little closer to where it really is. */
  nudge(k) { this.ball.pos.addScaled(this.ballShift, k); this.ballShift.scale(1 - k); }
  coast(p, dt, k) {
    for (const t of ['slide', 'dive', 'stun', 'trip', 'celebrate', 'noTouch', 'tackleCd']) p[t] = Math.max(0, p[t] - dt);
    p.kickAnim = Math.max(0, p.kickAnim - dt * 3.2);
    if (p.pos.y > 0 || p.jumpV > 0) { p.jumpV -= G * dt; p.pos.y = Math.max(0, p.pos.y + p.jumpV * dt); if (!p.pos.y) p.jumpV = 0; }
    p.pos.x += p.vel.x * dt + p.shift.x * k; p.pos.z += p.vel.z * dt + p.shift.z * k; p.shift.scale(1 - k);
    p.yaw += angleDiff(p.yaw, p.toYaw) * k;
    p.animPhase += dt * Math.PI * 2 * strideRate(p.vel.lenXZ());
  }
  // The host decides about these.
  spunOff() { return false; }
  dodge() { /* not here */ }

  // ---------------------------------------------------------------- to the host
  /** Every frame: where you want to go. */
  after() {
    const h = this.human, s = this.flip ? -1 : 1, r = (v) => Math.round(v * 1000) / 1000;
    if (!h) return;
    const i = h.input, yaw = i.faceYaw === null ? null : r(i.faceYaw + (this.flip ? Math.PI : 0));
    this.seq++;
    this.past.push({ seq: this.seq, x: h.pos.x, z: h.pos.z, at: clock() });
    if (this.past.length > 180) this.past.shift();
    this.link.sendFast([this.seq, other(h.id, this.flip), r(i.move.x * s), r(i.move.z * s), +i.sprint, +i.closeControl, +i.pressing, yaw]);
  }
  ask(k, more = {}) { this.link.send({ t: 'do', c: { k, id: this.human ? other(this.human.id, this.flip) : -1, ...more } }); }
  /** What you just did shows at once; until the host has heard of it, it isn't taken back. */
  hush() { this.quiet = this.seq + 3; this.quietUntil = clock() + 0.6; }

  kick(p, { kind, power, target, receiver, curl = 0, exact, open }) {
    if (p !== this.human || this.auto) return false;
    if (this.state === 'restart' ? this.restart?.taker !== p || !this.takerReady() : !this.canReach(p)) return false;
    const s = this.flip ? -1 : 1;
    this.ask('kick', { kind, power, x: target.x * s, y: target.y, z: target.z * s, to: receiver ? other(receiver.id, this.flip) : -1, curl, exact: !!exact, open: !!open });
    p.kickAnim = 1; p.kickKind = kind; p.noTouch = 0.28;
    this.kicked = this.time; this.emit('kick', { player: p, strength: 8 + power * 20, kind });
    this.hush();
    return true;
  }
  tackle(p) {
    if (p.tackleCd > 0 || p.stun > 0 || p.slide > 0) return false;
    p.tackleCd = 0.9; p.kickAnim = 0.8; p.kickKind = 'tackle';
    this.ask('tackle'); this.hush();
    return false;
  }
  slideTackle(p) {
    const { yaw } = p;
    if (!p.startSlide()) return false;
    this.ask('slide', { yaw: yaw + (this.flip ? Math.PI : 0) }); this.hush();
    return true;
  }
  flickUp(p) { const did = super.flickUp(p); if (did) { this.ask('flick'); this.hush(); } return did; }
  jump(p) { if (p.onGround && p.stun <= 0 && p.slide <= 0) { p.jump(); this.ask('jump'); this.hush(); } }
  requestPass(p) { super.requestPass(p); this.ask('ask'); }
  switchToBest(pick = null) { if (this.human && !this.opts.playerLock) this.ask('switch', { to: pick ? other(pick.id, this.flip) : -1 }); }
  setAuto(on) { super.setAuto(on); this.ask('auto', { on }); }
  setSwitching(opts) { Object.assign(this.opts, opts); this.ask('seat', { opts }); }
  setTactics(team, patch) { super.setTactics(team, patch); this.ask('plan', { patch }); }
  swapPlayers(team, a, b) {
    const ref = (p) => (this.teams[team].players.includes(p) ? { p: other(p.id, this.flip) } : { b: p.squad }), refs = { a: ref(a), b: ref(b) }, wrong = super.swapPlayers(team, a, b);
    if (!wrong) this.ask('swap', refs);
    return wrong;
  }
  newBall() { /* there is only the one */ }
}
