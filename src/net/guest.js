// The friend's copy of the match. It looks and answers like a Match, so the
// controls, the camera and the menus don't know the difference, but nothing is
// decided here: your own player moves at once, everyone else and the ball
// follow what the host says, and what you do is sent there.
import { Match, LABELS } from '../sim/match.js';
import { Ball } from '../sim/ball.js';
import { Player, ROLE, strideRate } from '../sim/player.js';
import { V3, angleDiff } from '../sim/vec.js';
import { G } from '../sim/constants.js';
import { squadNames } from '../sim/teams.js';
import { armband } from '../sim/squad.js';
import { starAttrs } from '../sim/stars.js';
import { readSnapshot, other, unpack, cleanPlan, num, angle, LOCAL } from './wire.js';

const FROZEN = ['goal', 'var', 'halftime', 'fulltime'];
const STATES = ['kickoff', 'play', 'dead', 'restart', ...FROZEN];
// Events that are about a player, or a team.
const BY = new Set(['kick', 'spill', 'ankles', 'tackle', 'shot', 'miss', 'save']), OF = new Set(['goal', 'restart', 'card', 'injury', 'medic', 'squad', 'disallowed']);
const TIMERS = ['slide', 'dive', 'stun', 'trip', 'kickAnim', 'celebrate', 'skill'];
// What a match says on the screen. From a stranger you read nothing else, so a new text in the sim has to be added here too.
const SAID = new Set([...Object.values(LABELS), 'HALF TIME', 'FULL TIME', 'OFFSIDE', 'FOUL', 'FOUL: LAST WARNING', 'FOUL ON THE KEEPER',
  'Possible penalty', 'Possible red card', 'Possible offside', 'Possible foul before the goal', 'Offside', 'No goal: offside', 'Goal stands: onside', 'No goal: foul in the build-up', 'Goal stands: fair challenge',
  'Penalty given', 'No penalty: outside the box', 'Red card', 'No card: just a foul', 'Yellow card', 'Yellow card, not red']);
const said = (text) => String(text ?? '').split(' · ').every((t) => SAID.has(t) || /^\+\d{1,2} ADDED TIME$/.test(t));
const whole = (v, a, b, or = 0) => Math.round(num(v, a, b, or));
const cleanStats = (s) => ({ shots: whole(s?.shots, 0, 999), onTarget: whole(s?.onTarget, 0, 999), passes: whole(s?.passes, 0, 9999), possession: num(s?.possession, 0, 1e5), fouls: whole(s?.fouls, 0, 999) });
const USUAL = Object.fromEntries(Object.keys(starAttrs()).map((k) => [k, 0.6])); // for what isn't said about a player
const FAR_OFF = 1e6;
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
    const news = !!msg.roster && this.squads(msg.roster);
    if (msg.meta) this.setMeta(msg.meta, msg.since);
    for (const e of Array.isArray(msg.events) ? msg.events : []) {
      if (!e || typeof e !== 'object' || LOCAL.has(e.type)) continue;
      const v = unpack(e, (n) => this.find(n));
      for (const k of ['player', 'scorer', 'from', ...(v.type === 'goal' || v.type === 'ankles' ? ['by'] : [])]) if (v[k] && !(v[k] instanceof Player)) v[k] = null;
      for (const [k, most] of [['strength', 60], ['times', 99]]) if (k in v) v[k] = num(v[k], 0, most);
      v.yaw = angle(v.yaw);
      for (const k of ['team']) if (k in v) v[k] = this.side(v[k]);
      if ((BY.has(v.type) && !v.player) || (v.type === 'ankles' && !v.by) || (OF.has(v.type) && v.team !== 0 && v.team !== 1)) continue; // nobody who is here
      if (this.stranger && v.name) { const t = this.teams[v.team]; v.name = [...(t?.players || []), ...(t?.bench || []), ...(t?.off || [])].find((p) => p.number === v.number)?.name || this.known(v.name); }
      if (v.type === 'squad') { v.on = this.known(v.on); v.off = this.known(v.off); }
      if (v.type === 'restart') { if (!Object.hasOwn(LABELS, v.kind)) continue; v.text = LABELS[v.kind]; }
      if (v.type === 'card') v.color = v.color === 'red' ? 'red' : 'yellow';
      if (['toast', 'var', 'verdict'].includes(v.type)) {
        v.text = String(v.text ?? '');
        if (this.stranger && !said(v.text)) { if (v.type === 'toast') continue; v.text = v.type === 'var' ? 'Possible foul' : v.changed ? 'Decision changed' : 'Decision stands'; }
      }
      if (this.flip && Number.isFinite(v.line)) v.line = -v.line;
      if (this.flip && Number.isFinite(v.yaw)) v.yaw += Math.PI;
      if (v.type === 'squad') { v.changed = []; delete v.gone; if (!v.on) continue; } // who is who has been seen to
      if (v.type === 'card') v.mine = v.friends;
      if (v.type === 'kick' && v.player === this.human && this.time - this.kicked < 1) continue; // you heard it already
      if (v.type === 'restart' && this.human && Number.isFinite(v.yaw)) this.human.yaw = v.yaw;
      if (v.type === 'placed') { if (!v.player || v.yaw === null) continue; v.player.yaw = v.player.toYaw = v.yaw; }
      if (v.stats) this.stats = [0, 1].map((t) => cleanStats(v.stats[this.side(t)]));
      if (v.type !== 'var') v.time = this.time;
      this.events.push(v);
    }
    return news;
  }

  /** Who plays and who sits where. False if it isn't two whole squads: then everything stays as it was. */
  squads(list) {
    const lists = this.teams.map((team) => {
      const from = list[this.side(team.id)];
      if (![from?.players, from?.bench, from?.off].every((l) => Array.isArray(l) && l.every((q) => q && typeof q === 'object'))) return null;
      const here = from.players.map((q) => [this.byId.get(other(q.id, this.flip)), q]).filter(([p], i, all) => p?.team === team.id && this.players.includes(p) && all.findIndex(([o]) => o === p) === i);
      return here.length ? { from, here } : null;
    });
    if (!lists.every(Boolean)) return false;
    for (const team of this.teams) {
      const { from, here: pairs } = lists[team.id], names = this.names[team.id];
      const person = (q) => {
        const squad = whole(q.squad, 0, names.length - 1), attrs = Object.fromEntries(Object.entries({ ...USUAL, ...q.attrs }).map(([k, v]) => [k, v === null ? v : num(v, 0, 2, 0.6)]));
        return { name: names[squad] || '', number: whole(q.number, 0, 99), squad, natural: /^[A-Z]{2,3}$/.test(q.natural) ? q.natural : 'CM', attrs, fit: num(q.fit, 0, 1, 1), yellow: whole(q.yellow, 0, 2), goals: whole(q.goals, 0, 99), hurt: ['injury', 'knock'].includes(q.hurt) ? q.hurt : null, hurtFor: Infinity, halved: false, // the host says when they are fit again
          ...(q.red && { red: q.red === 'banned' ? 'banned' : true }) };
      };
      Object.assign(team.tactics, cleanPlan(from.tactics));
      team.subs = whole(from.subs, 0, 9);
      team.bench = from.bench.map(person); team.off = from.off.map(person);
      const changed = [], here = [];
      for (const [p, q] of pairs) {
        const is = person(q), role = Object.hasOwn(ROLE, q.role) ? q.role : p.role;
        if (p.name !== is.name || p.role !== role) changed.push(p);
        Object.assign(p, is, { index: whole(q.index, 0, 10), role, home: { x: num(q.home?.[0], -60, 60, p.home.x), z: num(q.home?.[1], -60, 60, p.home.z) } });
        here.push(p);
      }
      const gone = team.players.filter((p) => !here.includes(p));
      team.players = here;
      for (const p of gone) this.players.splice(this.players.indexOf(p), 1);
      armband(this, team);
      if (changed.length) this.emit('squad', { team: team.id, changed });
      for (const p of gone) this.emit('squad', { team: team.id, changed: [], gone: p });
    }
    return true;
  }

  setMeta(m, since) {
    if (m.state !== this.state || !!m.restart !== !!this.restart) this.stateTime = num(since, 0, FAR_OFF);
    this.state = STATES.includes(m.state) ? m.state : 'play'; this.half = m.half === 2 ? 2 : 1; this.added = m.added === null ? null : num(m.added, 0, 99, null);
    for (const t of this.teams) { t.score = whole(m.scores?.[this.side(t.id)], 0, 99, t.score); t.attackDir = (m.dirs?.[this.side(t.id)] < 0 ? -1 : 1) * (this.flip ? -1 : 1); }
    const r = m.restart, s = this.flip ? -1 : 1, taker = r && Object.hasOwn(LABELS, r.type) ? this.find(r.taker) : null;
    this.restart = taker ? { type: r.type, team: taker.team, at: new V3(num(r.at?.[0], -60, 60) * s, 0, num(r.at?.[1], -60, 60) * s), taker } : null;
    if ((r || this.state === 'restart') && !taker) this.state = 'play';
    this.passTarget = this.find(m.target); this.lastOwnerTeam = [0, 1].includes(m.last) ? this.side(m.last) : null;
    this.ball.lastTouch = this.find(m.touch);
    const k = m.kick || {};
    this.lastKick = { time: num(k.time, -10, FAR_OFF, -10), kind: k.kind, speed: num(k.speed, 0, 99), volley: !!k.volley, set: k.set || null, from: num(k.from, 0, 200), player: this.find(k.player), shot: k.kind === 'shot' };
    this.them = this.find(m.them);
    // The same goal stays the same object: its pictures are kept by it.
    for (const k of ['goals', 'cards']) {
      if (!Array.isArray(m[k])) continue;
      const key = (e) => JSON.stringify([e.team, e.name, e.when, e.color, e.index]);
      this[k] = m[k].filter((e) => e?.team === 0 || e?.team === 1).map((e) => { const team = this.side(e.team), now = { ...e, team, minute: num(e.minute, 0, 999), name: (this.stranger && this.names[team]?.[e.index]) || this.known(e.name), ...(e.assist && { assist: this.known(e.assist) }) }; return this[k].find((o) => key(o) === key(now)) || now; });
    }
    const mine = this.find(m.you), you = mine?.team === 0 ? mine : null;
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
    const me = this.human?.isHuman ? this.human : null;
    for (const q of s.players) {
      const p = this.byId.get(q.id);
      if (!p) continue;
      p.stamina = q.stamina; p.watch = q.watch; p.cheer = q.cheer;
      if (p === me) {
        if (!quiet) {
          for (const k of TIMERS) p[k] = q[k];
          p.kickKind = q.kickKind; p.kickSide = q.kickSide; p.skillKind = q.skillKind; p.holding = q.holding; p.diveDir.set(q.dx, q.dy, q.dz);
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
      p.kickKind = q.kickKind; p.kickSide = q.kickSide; p.skillKind = q.skillKind; p.holding = q.holding; p.jumpV = q.jumpV; p.pos.y = q.y;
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
    const frozen = FROZEN.includes(this.state), b = this.ball, me = this.human?.isHuman ? this.human : null, k = 1 - Math.exp(-dt * 18);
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
    p.skill = Math.abs(p.skill) <= dt ? 0 : p.skill - Math.sign(p.skill) * dt;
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
  skill(p, kind, side) { const did = super.skill(p, kind, side); if (did) { this.ask('skill', { kind, side: side < 0 ? -1 : 1 }); this.hush(); } return did; }
  jump(p) { if (p.onGround && p.stun <= 0 && p.slide <= 0) { p.jump(); this.ask('jump'); this.hush(); } }
  requestPass(p) { super.requestPass(p); this.ask('ask'); }
  switchToBest(pick = null) { if (this.human && !this.opts.playerLock) this.ask('switch', { to: pick ? other(pick.id, this.flip) : -1 }); }
  setAuto(on) { super.setAuto(on); this.ask('auto', { on }); }
  setLets(on) { super.setLets(on); this.ask('lets', { on }); }
  handBack() { /* the host says who you are */ }
  leap(p, z, y) { const did = p === this.human && super.leap(p, z, y); if (did) { this.ask('leap', { z: this.flip ? -z : z, y }); this.hush(); } return did; }
  setSwitching(opts) { Object.assign(this.opts, opts); this.ask('seat', { opts }); }
  arrange() { /* the host decides who goes where, and says so */ }
  setTactics(team, patch) { super.setTactics(team, patch); this.ask('plan', { patch }); }
  swapPlayers(team, a, b) {
    const ref = (p) => (this.teams[team].players.includes(p) ? { p: other(p.id, this.flip) } : { b: p.squad }), refs = { a: ref(a), b: ref(b) }, wrong = super.swapPlayers(team, a, b);
    if (!wrong) this.ask('swap', refs);
    return wrong;
  }
  newBall() { /* there is only the one */ }
}
