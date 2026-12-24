import { V3, clamp, makeRng, dirFromYaw, angleDiff } from './vec.js';
import { Ball, solveElevation, GRASS_GRIP } from './ball.js';
import { Player, ROLE, TRIP_TIME, DIVE_TIME, SKILL_TIME, fullStamina } from './player.js';
import { NATURAL, makeAttrs, makeName, squadNames, squadNumbers } from './teams.js';
import { rearrange, startersOf } from './places.js';
import { FORMATIONS, defaultTactics, applyFormation, adaptAI, MENTALITY, CAGE_FORMATION, playerAt, positionName } from './tactics.js';
import {
  HALF_L, HALF_W, PEN_SPOT, GOAL_W, GOAL_H, BALL_R, PLAYER_R, HEAD_H, BOX_DEPTH, BOX_W,
  CIRCLE_R, FK_DIST, RUN_X, RUN_Z, SCALE, BALL_ROLL_DECEL, BALL_MAGNUS, G, SIM_DT, setArena,
} from './constants.js';
import { thinkTeam, penaltySpot, leapAt, distToSegment, interceptPoint } from './ai.js';
import { startShootout, stepShootout, scored } from './shootout.js';
import { startKeeping, stepKeeping, nextKick } from './keeping.js';
import { armband, makeBench, swapPlayers, leaveOut, aiSubs, SUBS } from './squad.js';
import { celebrate, revel } from './celebrate.js';
import { starAttrs } from './stars.js';
import { injure, impact, strains, tend } from './injuries.js';
import { foul, endReview, closeCall, offsideCheck, goalReview, VAR_TIME } from './referee.js';

const DIFFICULTY = {
  amateur: { aiQuality: 0.68, react: 0.38, decide: 0.45, gk: 0.66, tricks: 0.55 },
  normal: { aiQuality: 0.74, react: 0.32, decide: 0.37, gk: 0.75, tricks: 0.75 },
  pro: { aiQuality: 0.8, react: 0.26, decide: 0.3, gk: 0.83, tricks: 0.95 },
  world: { aiQuality: 0.92, react: 0.16, decide: 0.18, gk: 0.95, tricks: 1 },
};

const RAINBOW = 6.6; // m/s upwards: well over a head two steps away
const FLICK = 4.5; // m/s upwards: about waist high, a second in the air
// Who takes part in practice (squad indices), by arena. Yours, then theirs.
const PRACTICE_SQUADS = {
  full: { mine: [0, 8, 9, 10], keeper: [0], defenders: [0, 1, 2, 3, 4], goal: [0, 6, 7, 8, 9, 10] },
  cage: { mine: [0, 2, 3, 4], keeper: [0], defenders: [0, 1, 2], goal: [0, 1, 2, 3, 4] },
};
// While one of these is set up the clock only creeps on; the rest is made up in added time (match minutes each).
const LEADS = 15; // metres: this close to the captain energy comes back a quarter sooner
const SET_PIECES = ['freekick', 'penalty', 'corner', 'goalkick', 'throw'], CREEP = 0.1;
// After the whistle the ball runs on and everyone finds their place, before it
// is put down (seconds).
const SETTLE = { corner: 2.2, goalkick: 2.2, freekick: 2.2, penalty: 2.6 };
const LOST = { goal: 0.7, card: 0.5, var: 1.2, squad: 0.3 };
export const LABELS = { throw: 'Throw-in', corner: 'Corner', goalkick: 'Goal kick', freekick: 'Free kick', penalty: 'PENALTY!', kickoff: 'Kick-off' };
/** How hard someone is to take the ball off. */
const onBall = (o) => 0.35 * o.attrs.dribble + 0.65 * o.attrs.control;
/** The angle between a direction and a velocity of `speed`. */
const turnOf = (x, z, vel, speed) => Math.acos(clamp((x * vel.x + z * vel.z) / (speed || 1), -1, 1));
const tmpA = new V3();
const tmpB = new V3();
const tmpC = new V3(), tmpD = new V3();
const LEGS = [0.12, 0.13], CHEST = [0.14, 0.15], HEAD = [0, 0.13]; // half the width beyond the thickness, and that
const LEG = 0.085, LIMBS = [0, 1].map(() => [new V3(), new V3(), new V3()]); // a keeper's legs, see Player.legs
const CAGE_TIRE = 1.4, CAGE_PANT = 6; // short sprints and no throw-ins to get your breath back
const CAGE_TACKLE = 1 / 3; // there is a tackle every few steps in there: each takes that much of the energy
const TACKLE = 1.35; // how far a leg gets to the ball
/** The point of the line a..b nearest to `p`, into `out`; returns how far along it is, 0..1. */
function nearest(p, a, b, out) {
  const x = b.x - a.x, y = b.y - a.y, z = b.z - a.z;
  const t = clamp(((p.x - a.x) * x + (p.y - a.y) * y + (p.z - a.z) * z) / (x * x + y * y + z * z || 1), 0, 1);
  out.set(a.x + x * t, a.y + y * t, a.z + z * t);
  return t;
}

function launch(b, { speed, spin, grip = GRASS_GRIP }, yaw, elev) {
  const ce = Math.cos(elev);
  b.vel.set(Math.cos(yaw) * ce * speed, Math.sin(elev) * speed, Math.sin(yaw) * ce * speed);
  b.spin.copy(spin);
  b.grip = grip; b.slow = 0;
}

export class Match {
  constructor(opts = {}) {
    this.opts = Object.assign({ halfSeconds: 240, difficulty: 'pro', humanTeam: 0, first: 0, playerLock: false, position: 'ST', seed: 7, clubs: null, autoSwitch: false,
      arena: 'full', // 'full' (11-a-side) | 'cage' (5-a-side, walls)
      var: true, // the video referee looks at close calls again
      injuries: true,
      squads: null, // in a career: who plays, for each side (matchSquads in career.js)
      referee: false, // you have the whistle: the match gives nothing by itself, and is played rougher
      out: [], banned: [], // your players who are injured or suspended (places in the squad)
      practice: null, // null | 'keeper' | 'defenders': no clock, ball comes back to you | 'goal': you are the keeper (sim/keeping.js)
      kicks: 'both', // in goal: 'pens' | 'shots' | 'both'
    }, opts);
    setArena(this.opts.arena);
    this.cage = this.opts.arena === 'cage';
    this.rng = makeRng(this.opts.seed);
    this.luck = makeRng(this.opts.seed * 17 + 3); // injuries have their own dice
    for (let i = 0; i < 8; i++) this.luck();
    this.diff = DIFFICULTY[this.opts.difficulty] || DIFFICULTY.pro;
    this.keeperDiff = DIFFICULTY[this.opts.keeper] || this.diff; // the other side's keeper has a level of their own
    this.ball = new Ball();
    this.time = 0;
    this.clock = 0;
    this.half = 1;
    this.lost = 0; this.added = null; // added time: running total, then the minutes shown at the end of the half
    this.takenAt = -99; // the last corner, free kick or penalty
    this.push = null; // the attack that is on when the time is up: { team, far, time }, how far it has come and when
    this.state = 'kickoff';
    this.stateTime = 0;
    this.events = [];
    this.players = [];
    this.goals = []; // { team, index, minute, name, assist }: index is null for an own goal, and name whose it was
    this.cards = []; // { team, color, name, minute }
    this.touched = []; this.played = []; // by team: the last touch of any kind, and when one of them last had the ball or kicked it
    this.lastKick = { time: -10, player: null, kind: null };
    this.passTarget = null;
    this.passRequest = null; // {player, time} human calling for the ball
    this.offsideFlags = new Set();
    this.restart = null;
    this.stats = [0, 1].map(() => ({ shots: 0, onTarget: 0, passes: 0, possession: 0, fouls: 0 }));

    this.teams = [0, 1].map((id) => ({
      id,
      club: this.opts.clubs ? this.opts.clubs[id] : null,
      attackDir: id === 0 ? 1 : -1,
      score: 0,
      plan: this.opts.tactics?.[id] || null, // what an AI side goes back to when level
      players: [],
      tactics: Object.assign(defaultTactics(), this.opts.tactics ? this.opts.tactics[id] : null),
      wonAt: -10,
      bench: [], off: [], subs: SUBS, // off: substituted or sent off, not coming back
      slots: this.cage ? CAGE_FORMATION : null,
    }));
    for (const team of this.teams) {
      const edge = ((team.club?.rating ?? 80) - 80) / 100;
      const ours = this.managed(team.id), quality = (ours ? 0.82 : this.diff.aiQuality) + edge;
      const known = team.club?.id ?? -1;
      const names = known < 0 ? null : squadNames(known), numbers = squadNumbers(known);
      const squad = PRACTICE_SQUADS[this.opts.arena];
      const stars = team.id === this.opts.humanTeam ? this.opts.stars || [] : []; // 99 at everything (sim/stars.js)
      const people = this.opts.squads?.[team.id].map((q) => ({ ...q, attrs: ours ? q.attrs : this.tuned(q.attrs) }));
      const lined = people ? null : startersOf(team.tactics, this.cage, stars); // who starts where; in a career that is settled already
      const inGoal = this.opts.practice === 'goal', picked = !this.opts.practice ? null : team.id !== this.opts.humanTeam ? squad[this.opts.practice] : inGoal ? [0] : squad.mine;
      (team.slots || FORMATIONS[team.tactics.formation] || FORMATIONS['4-3-3']).forEach((slot, i) => {
        if (picked && !picked.includes(i) && !(this.cage && !inGoal && stars.includes(lined?.five[i]))) return;
        const attrs = makeAttrs(positionName({ role: slot.role, home: slot }, this.cage), this.rng, quality);
        if (slot.role === ROLE.GK && !ours) attrs.keeper = Math.min(0.97, this.keeperDiff.gk + edge);
        const at = lined ? lined.five[i] : i, name = names ? names[at] : makeName(this.rng);
        const p = new Player({ team: team.id, index: i, role: slot.role, number: numbers[at], home: { x: slot.x, z: slot.z }, name, attrs: stars.includes(at) ? starAttrs() : attrs, squad: at, pos: NATURAL[at] });
        const who = people?.[i];
        if (who) { Object.assign(p, { name: who.name, number: who.number, squad: who.id, natural: who.natural, attrs: { ...p.attrs, ...who.attrs }, fit: who.fit }); p.stamina = fullStamina(p.attrs) * who.fit; }
        if (!this.opts.practice) p.tire = (this.cage ? CAGE_TIRE : 0.8) / (2 * this.opts.halfSeconds);
        if (this.cage && !this.opts.practice) p.pant = CAGE_PANT;
        team.players.push(p);
        this.players.push(p);
      });
      if (people) team.bench = people.slice(11).map((q) => ({ name: q.name, number: q.number, squad: q.id, natural: q.natural, attrs: q.attrs, stamina: fullStamina(q.attrs) * q.fit, fit: q.fit, yellow: 0, warned: false, goals: 0, hurt: null, hurtFor: 0, halved: false }));
      else if (!picked) team.bench = makeBench(this, team, quality, names, lined.bench, !ours && Math.min(0.97, this.keeperDiff.gk + edge));
      for (const p of team.bench) if (stars.includes(p.squad)) { p.attrs = starAttrs(); p.stamina = fullStamina(p.attrs); }
      applyFormation(team);
      if (team.id === this.opts.humanTeam && !picked && !this.cage) leaveOut(team, this.opts.out, this.opts.banned);
    }
    for (const team of this.teams) armband(this, team);
    this.human = null;
    if (this.opts.humanTeam !== null && this.opts.humanTeam !== undefined) {
      this.setHuman(this.atPosition(this.opts.position, this.opts.spot));
    }
    this.players.forEach((p) => { p.id = p.team * 20 + this.teams[p.team].players.indexOf(p); }); // a name for this place on the pitch, for the network
    this.setupKickoff(this.opts.first); // the other side starts the second half
  }

  /** What a computer player from a career can do at this level. */
  tuned(attrs) {
    const by = this.diff.aiQuality / 0.8, a = Object.fromEntries(Object.entries(attrs).map(([k, v]) => [k, k === 'rate' ? v : Math.min(0.99, v * by)]));
    if (attrs.rate) a.keeper = clamp(this.keeperDiff.gk + attrs.rate - 0.72, 0.4, 0.97);
    return a;
  }

  // Slot 9 is the striker in every formation; the cage's is the last slot.
  striker(team) { return team.players.find((p) => p.index === (this.cage ? 4 : 9)) || team.players[team.players.length - 1]; }

  /** The one you play as: position is such as 'LB', spot tells two centre-backs apart. The striker if there is no such thing. */
  atPosition(position, spot, team = this.opts.humanTeam) {
    const t = this.teams[team];
    return (position !== 'GK' && playerAt(t.players, position, this.cage, spot)) || this.striker(t);
  }

  // One predicted ball trajectory per tick, shared by all AI queries.
  predictBall(t, out = new V3()) {
    if (this.pathTick !== this.tick || !this.path) {
      this.pathTick = this.tick;
      if (!this.path) { this.path = []; for (let i = 0; i <= 30; i++) this.path.push(new V3()); }
      const sim = this.pathBall || (this.pathBall = new Ball());
      sim.pos.copy(this.ball.pos); sim.prev.copy(this.ball.pos); sim.vel.copy(this.ball.vel); sim.spin.copy(this.ball.spin); sim.grip = this.ball.grip; sim.slow = this.ball.slow;
      this.path[0].copy(sim.pos);
      for (let i = 1; i <= 30; i++) { sim.step(0.05); sim.step(0.05); this.path[i].copy(sim.pos); }
      sim.events.length = 0;
    }
    const f = Math.min(Math.max(t, 0) / 0.1, 29.999);
    const i = Math.floor(f), k = f - i;
    const a = this.path[i], c = this.path[i + 1];
    return out.set(a.x + (c.x - a.x) * k, a.y + (c.y - a.y) * k, a.z + (c.z - a.z) * k);
  }

  emit(type, data = {}) { if (this.clock > 0) this.lost += LOST[type] || 0; this.events.push({ type, time: this.time, ...data }); }

  // Playing online there are two people. The match itself holds what there is to
  // know about you (human, auto, pickedAt...); `friend` holds the same about
  // the other one: that is the `seat` in the methods below.
  get seats() { return this.friend ? [this, this.friend] : [this]; }
  /** The players that are someone's right now. */
  get people() { return this.seats.map((s) => s.human).filter(Boolean); }
  /** Is somebody of this team holding Pressure? */
  hunting(team) { return this.people.some((h) => h.team === team && h.isHuman && h.input.pressing); }
  /** Does a person run this team? */
  managed(team) { return team === this.opts.humanTeam || team === (this.friend ? this.friend.team : this.opts.friendTeam); }
  /** opts: { autoSwitch, playerLock, position, spot }, like your own in this.opts. */
  addFriend(team, opts) {
    this.friend = { team, human: null, opts };
    const p = this.atPosition(opts.position, opts.spot, team), t = this.teams[team];
    this.setHuman(p === this.human ? t.players.find((q) => q.index === (this.cage ? 3 : 8)) || t.players.find((q) => q !== p && q.role !== ROLE.GK) : p, this.friend);
  }
  dropFriend() { this.setHuman(null, this.friend); this.friend = null; this.opts.friendTeam = null; }

  setHuman(p, seat = this) {
    if (seat.human === p || (p && this.people.includes(p))) return;
    if (seat.human) { seat.human.isHuman = false; seat.human.input.faceYaw = null; seat.human.input.pressing = false; }
    seat.human = p;
    if (p) { p.isHuman = this.plays(p, seat); p.jumpV = Math.min(0, p.jumpV); this.emit('switch', { player: p }); } // a jump they had just begun is not yours: back down
  }
  /** Do you move them yourself? Not with Auto play on, nor in goal if you leave that to the keeper. */
  plays(p, seat) { return !seat.auto && !(seat.lets && p.role === ROLE.GK); }
  /** Auto play: the computer moves your player, whoever that is. */
  setAuto(on, seat = this) { seat.auto = on; this.yield(seat); }
  /** A penalty against you: the keeper dives by themselves. */
  setLets(on, seat = this) { seat.lets = on; if (seat.human?.role === ROLE.GK) this.yield(seat); }
  yield(seat) {
    const p = seat.human;
    if (p) { p.isHuman = this.plays(p, seat); p.input.faceYaw = null; p.input.pressing = false; }
  }

  // ------------------------------------------------------------ in goal
  /** A penalty against this seat's team: they are the keeper until it is over. */
  keepGoal(seat, against) {
    const h = seat.human, gk = h && this.teams[h.team].players[0];
    if (!h || h.team === against || seat.back || gk.role !== ROLE.GK || this.people.includes(gk)) return;
    seat.back = h;
    this.setHuman(gk, seat);
  }
  /** ...and then somebody on the pitch again. now: whether it is over or not. */
  handBack(now = false) {
    const { state, restart: r, lastKick: k } = this;
    for (const s of this.seats) {
      if (!s.back) continue;
      const gk = s.human, waits = r?.type === 'penalty' && r.team !== gk?.team && (state === 'restart' || state === 'dead');
      if (!now && (waits || this.shootout || (state === 'play' && !this.ball.owner && k.set === 'penalty' && this.time - k.time < 1.1) || (state === 'goal' && this.stateTime < 1.2))) continue;
      const { back } = s, here = this.players.includes(back) && !this.people.includes(back);
      s.back = null;
      const to = here && (s.opts.playerLock || this.shootout) ? back : (gk && this.bestSwitch([], gk.team)) || (here ? back : null);
      if (to) this.autoTo(to, s);
    }
  }
  /** Can they dive now, for a penalty? */
  canLeap(gk) {
    const { state, restart: r, lastKick: k } = this;
    return gk.role === ROLE.GK && gk.dive <= 0 && gk.stun <= 0 && gk.onGround
      && (state === 'restart' ? r?.type === 'penalty' && r.team !== gk.team : state === 'play' && k.set === 'penalty' && this.time - k.time < 1.1);
  }
  /** Dive for this spot in your goal. The middle: stay on your feet, or jump for a high one. */
  leap(gk, z, y) {
    if (!this.canLeap(gk)) return false;
    gk.yaw = gk.pos.x > 0 ? Math.PI : 0; // square to the goal, wherever you look
    const side = (z - gk.pos.z) * Math.cos(gk.yaw);
    if (Math.abs(side) < 0.45) { if (y > 1.7) gk.jump(); return true; }
    leapAt(gk, { t: 0.3, side, y: clamp(y, 0.2, 2.3) });
    return true;
  }

  goalX(teamId) { return -this.teams[teamId].attackDir * HALF_L; } // own goal line x
  attackGoalX(teamId) { return this.teams[teamId].attackDir * HALF_L; }
  opponents(teamId) { return this.teams[1 - teamId].players; }

  // ------------------------------------------------------------------ setup
  setupKickoff(teamId) {
    if (this.opts.practice) { this.setupPractice(); return; }
    this.handBack(true);
    this.kickoffTeam = teamId;
    this.ball.reset(0, 0);
    this.touched = []; this.played = [];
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
        p.stun = p.trip = p.slide = p.dive = p.jumpV = p.celebrate = p.kickAnim = 0; p.holding = false; p.stamina = Math.max(p.stamina, 0.6 * p.maxStamina);
      });
    }
    // Taker on the ball, partner beside.
    const t = this.teams[teamId];
    // Your team's kick-offs are always yours: with one fixed player it is them, else you become the striker.
    const own = this.seats.filter((s) => s.human?.team === teamId), fixed = own.find((s) => s.opts.playerLock);
    const taker = fixed ? fixed.human : this.striker(t);
    for (const s of own) if (!s.opts.playerLock) this.setHuman(taker, s); // the first of two; the other stays who they are
    taker.pos.set(-0.5 * t.attackDir, 0, 0);
    const partner = t.players.find((p) => p.index === (this.cage ? 3 : 8));
    if (partner && partner !== taker) partner.pos.set(-1 * t.attackDir, 0, (this.cage ? 5 : -8) * t.attackDir);
    this.beginRestart('kickoff', teamId, new V3(0, 0, 0), taker);
  }

  // Practice: you start in front of goal with the ball, everyone else around you.
  setupPractice() {
    if (this.opts.practice === 'goal') { startKeeping(this); return; }
    const mine = this.teams[this.opts.humanTeam];
    const dir = mine.attackDir;
    for (const team of this.teams) {
      for (const p of team.players) {
        const own = team === mine;
        const x = p.role === ROLE.GK ? HALF_L - 0.6 : own ? -(HALF_L - BOX_DEPTH * 1.4) : HALF_L - BOX_DEPTH * 0.9;
        p.pos.set(-x * team.attackDir, 0, p.home.z * 0.7 * team.attackDir);
        p.vel.set(0, 0, 0);
        p.yaw = team.attackDir > 0 ? 0 : Math.PI;
        p.stun = p.trip = p.slide = p.dive = p.jumpV = p.celebrate = 0; p.stamina = p.maxStamina;
      }
    }
    this.human.pos.set(dir * (HALF_L - BOX_DEPTH * 1.7), 0, 0);
    this.human.yaw = dir > 0 ? 0 : Math.PI;
    this.emit('reset', {});
    this.newBall();
  }

  /** Practice: put a fresh ball at the human's feet, wherever they are. */
  newBall() {
    const h = this.human;
    if (!this.opts.practice || !h) return;
    if (this.keeping) { nextKick(this); return; }
    for (const p of this.players) { p.holding = false; p.ai.hold = 0; }
    h.stun = h.slide = h.dive = 0; h.noTouch = 0;
    h.pos.x = clamp(h.pos.x, -HALF_L + 1.5, HALF_L - 1.5);
    h.pos.z = clamp(h.pos.z, -HALF_W + 1.5, HALF_W - 1.5);
    const f = h.facing;
    this.ball.reset(clamp(h.pos.x + f.x * 0.7, -HALF_L + 0.5, HALF_L - 0.5), clamp(h.pos.z + f.z * 0.7, -HALF_W + 0.5, HALF_W - 0.5));
    this.ball.owner = h;
    this.ball.lastTouch = h;
    this.lastOwnerTeam = h.team;
    this.passTarget = null; this.passRequest = null; this.restart = null;
    this.offsideFlags.clear();
    this.state = 'play'; this.stateTime = 0;
  }

  /** The whistle has gone: give it a moment, then set up the restart. */
  award(type, team, at) {
    if (this.opts.practice || !SETTLE[type]) { this.beginRestart(type, team, at); return; }
    this.state = 'dead'; this.stateTime = 0;
    this.ball.owner = this.passTarget = this.passRequest = this.tight = this.missed = this.onside = null;
    this.offsideFlags.clear();
    for (const p of this.players) p.holding = false;
    this.restart = { type, team, at: at.clone(), taker: this.pickTaker(type, team, at) };
    this.emit('restart', { kind: type, team, text: LABELS[type] });
  }
  /** Seconds until the ball is put down. */
  get settling() { return this.state === 'dead' ? SETTLE[this.restart.type] - this.stateTime : 0; }

  /** The one named for it in the game plan, if they are on the pitch. Free kicks in your own half go to whoever is near. */
  namedTaker(type, teamId, at) {
    const { tactics, players, attackDir } = this.teams[teamId], squad = this.cage ? null : tactics.takers?.[type];
    if (!Number.isInteger(squad) || (type === 'freekick' && at.x * attackDir < 0)) return null;
    return players.find((p) => p.squad === squad && p.role !== ROLE.GK) || null;
  }
  pickTaker(type, teamId, at) {
    const named = this.namedTaker(type, teamId, at);
    if (named) return named;
    let best = null, bd = 1e9;
    // Penalties, free kicks you could score from and, playing one player only, corners are yours, whoever you are; other free kicks if you are not too far.
    const seat = this.cage ? null : this.seats.filter((s) => s.human?.team === teamId && s.human.role !== ROLE.GK).sort((a, c) => a.human.pos.distXZ(at) - c.human.pos.distXZ(at))[0];
    const h = seat?.human, yours = !!seat;
    if (yours && (type === 'penalty' || (type === 'corner' && seat.opts.playerLock) || (type === 'freekick' && Math.hypot(this.attackGoalX(teamId) - at.x, at.z) < 32))) return h;
    const favour = yours && type === 'freekick' && !seat.opts.playerLock ? 40 : 12;
    for (const p of this.teams[teamId].players) {
      if ((type === 'goalkick') !== (p.role === ROLE.GK)) continue;
      // Prefer the human for set pieces when they are close enough.
      const d = p.pos.distXZ(at) - (this.people.includes(p) ? favour : 0);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }

  beginRestart(type, teamId, at, taker = null) {
    const awarded = this.state === 'dead';
    if (this.opts.practice && !this.drilling) { this.newBall(); return; }
    this.state = 'restart';
    this.stateTime = 0;
    if (type !== 'penalty') this.handBack(true);
    this.passTarget = null;
    this.offsideFlags.clear();
    this.tight = this.missed = this.onside = null;
    this.ball.reset(at.x, at.z);
    if (type !== 'penalty') aiSubs(this);
    for (const p of this.players) { p.holding = false; p.slide = 0; p.dive = 0; p.skill = 0; }
    taker ||= this.pickTaker(type, teamId, at);
    // Stand the taker behind the ball, facing into the pitch.
    const toward = type === 'goalkick' || type === 'kickoff' || type === 'penalty' || type === 'freekick'
      ? new V3(this.attackGoalX(teamId) - at.x, 0, -at.z * 0.3) : new V3(-at.x * 0.5, 0, -at.z);
    if (type === 'penalty') toward.set(this.attackGoalX(teamId) - at.x, 0, 0);
    toward.normalizeXZ();
    taker.pos.set(clamp(at.x - toward.x * 0.7, -RUN_X, RUN_X), 0, clamp(at.z - toward.z * 0.7, -RUN_Z, RUN_Z));
    taker.vel.set(0, 0, 0); taker.jumpV = 0;
    // You are the player on the ball, so yours to take, unless you play one player only. In a shoot-out you take all of your side's.
    const next = this.seats.filter((s) => (this.shootout || !s.opts.playerLock) && s.human?.team === teamId).sort((a, c) => a.human.pos.distXZ(at) - c.human.pos.distXZ(at))[0];
    if (next && taker.role !== ROLE.GK) this.setHuman(taker, next);
    taker.yaw = Math.atan2(toward.z, toward.x);
    this.restart = { type, team: teamId, at: at.clone(), taker };
    if (type === 'throw') taker.holding = 'over'; // both hands, over the head
    if (!awarded) this.emit('restart', { kind: type, team: teamId, text: LABELS[type] });
    this.emit('placed', { kind: type, player: taker, yaw: taker.yaw });
    if (type === 'penalty') {
      // Everyone straight to where they wait for it.
      const gx = this.attackGoalX(teamId);
      for (const p of this.players) {
        if (p === taker) continue;
        if (penaltySpot(this, p, tmpA)) p.pos.set(tmpA.x, 0, tmpA.z);
        else if (p.team !== teamId) p.pos.set(gx - Math.sign(gx) * 0.25, 0, 0);
        p.vel.set(0, 0, 0);
        p.yaw = Math.atan2(at.z - p.pos.z, at.x - p.pos.x);
      }
      for (const s of this.seats) this.keepGoal(s, teamId);
    }
  }

  /** Practice: a set piece for you, `x` metres from their goal line and `z` from the middle. */
  drill(type, x, z) {
    const { team } = this.human, gx = this.attackGoalX(team), dir = Math.sign(gx);
    const at = type === 'penalty' ? new V3(gx - dir * PEN_SPOT, 0, 0) : type === 'corner' ? new V3(gx - dir * 0.4, 0, HALF_W - 0.4) : new V3(gx - dir * x, 0, Math.min(z, HALF_W));
    this.drilling = true;
    this.beginRestart(type, team, at, this.human);
    this.drilling = false;
  }

  takerReady() { return this.restart && this.stateTime > 0.4; }

  // ------------------------------------------------------------- main step
  update(dt = SIM_DT) {
    this.tick = (this.tick || 0) + 1;
    this.time += dt;
    this.stateTime += dt;
    if (this.back || this.friend?.back) this.handBack();

    if (this.shootout && this.state !== 'fulltime') { stepShootout(this, dt); return; }
    if (this.keeping) { stepKeeping(this, dt); return; }
    if (this.state === 'var') {
      this.stepPlayers(dt, true); this.rollOn(dt);
      if (this.stateTime > VAR_TIME) endReview(this);
      return;
    }
    if (this.state === 'goal') {
      if (this.goalCheck && this.stateTime > 1.6) { const check = this.goalCheck; this.goalCheck = null; check(); return; }
      if (this.stateTime > (this.opts.practice ? 1.6 : 4.4)) this.setupKickoff(this.kickoffTeam);
      this.stepPlayers(dt, true);
      this.ball.step(dt);
      return;
    }
    if (this.state === 'halftime') {
      this.stepPlayers(dt, true); this.rollOn(dt);
      if (this.stateTime > 3) {
        this.half = 2; this.clock = 0; this.lost = 0; this.added = null;
        for (const t of this.teams) t.attackDir *= -1;
        for (const p of this.players) { p.fit = Math.min(1, p.fit + 0.04); p.stamina = Math.min(1, p.breath + 0.4) * p.maxStamina; }
        this.setupKickoff(1 - this.opts.first);
      }
      return;
    }
    if (this.state === 'fulltime') { this.stepPlayers(dt, true); this.rollOn(dt); return; }

    if (!this.opts.practice) {
      // Slow during set pieces, and still until a kick-off is taken.
      const waiting = this.state !== 'play' && this.restart?.type;
      this.clock += dt * (!waiting ? 1 : SET_PIECES.includes(waiting) ? CREEP : 0);
      if (this.added === null && this.clock >= this.opts.halfSeconds) {
        this.added = clamp(Math.round(1 + this.lost), 1, 7);
        this.emit('toast', { text: `+${this.added} ADDED TIME` });
      }
      if (this.timeUp()) { // a cup needs a winner
        if (this.half === 2 && this.opts.golden && this.level()) startShootout(this); else this.blowUp();
        return;
      }
    }

    for (const t of this.teams) thinkTeam(this, t, dt);

    const has = this.ball.owner;
    if (has && this.dancing && has.team !== this.dancing.team) this.dancing = null; // lost it: counting starts again
    if (has) { this.stats[has.team].possession += dt; this.touched[has.team] = { player: has, time: this.time }; this.played[has.team] = this.time; }

    this.stepPlayers(dt, false);
    tend(this, dt);

    if (this.state === 'dead') {
      this.rollOn(dt);
      if (this.settling <= 0) { const r = this.restart; this.beginRestart(r.type, r.team, r.at, this.namedTaker(r.type, r.team, r.at) || r.taker); }
      return;
    }
    if (this.state === 'restart') {
      this.holdRestart(dt);
      return;
    }
    if (this.state !== 'play') return; // a tackle just now is being looked at

    this.controlBall(dt);
    const ot = this.ball.owner ? this.ball.owner.team : null;
    if (ot !== null && ot !== this.lastOwnerTeam) this.teams[ot].wonAt = this.time;
    if (ot !== null) for (const k of ['tight', 'missed', 'onside']) if (this[k] && this[k].team !== ot) this[k] = null; // that attack is over
    if (this.tick % 600 === 0) strains(this);
    if (ot !== null) { this.lastOwnerTeam = ot; this.passTarget = null; }
    if (this.tick % 600 === 0) for (const t of this.teams) if (!this.managed(t.id) && !this.opts.practice && this.opts.aiAdapts !== false) adaptAI(this, t);
    this.ball.step(dt);
    this.keeperSaves(dt);
    this.bodyDeflections();
    this.checkSlides();
    this.checkOutOfPlay();
    // Practice: a keeper who has it simply gives it back.
    if (this.opts.practice && this.ball.owner && this.ball.owner.holding && this.ball.owner.ai.hold > 0.9) this.newBall();
    for (const s of this.seats) this.autoSwitch(s);
  }

  /** Nobody is playing: the ball rolls on by itself and the stands stop it. A keeper keeps hold of it. */
  rollOn(dt) {
    const b = this.ball, { pos, vel } = b;
    if (b.owner?.holding) { this.controlBall(dt); return; }
    b.owner = null;
    b.step(dt);
    for (const [k, most] of [['x', HALF_L + 7], ['z', HALF_W + 7]]) {
      if (Math.abs(pos[k]) > most) { pos[k] = Math.sign(pos[k]) * most; vel[k] *= -0.25; }
    }
  }

  /** Level, with the goals of the first leg if there was one (opts.before: by team). */
  level() { const [a, b] = this.opts.before || [0, 0]; return this.teams[0].score + a === this.teams[1].score + b; }
  /** Goals in the penalty shoot-out, by team, or null if there was none. */
  get pens() { return this.shootout ? scored(this.shootout.kicks) : null; }
  /** How far ahead team 0 is: in penalties if there was a shoot-out, else in goals. */
  get margin() { const [a, b] = this.pens || this.teams.map((t) => t.score); return a - b; }
  /** The end of a half. */
  blowUp() {
    this.handBack(true);
    this.emit('whistle', { long: true });
    this.state = this.half === 1 ? 'halftime' : 'fulltime'; this.stateTime = 0; this.restart = null;
    for (const p of this.players) if (p.holding === 'over') p.holding = false; // no time for that throw
    this.emit('toast', { text: this.half === 1 ? 'HALF TIME' : 'FULL TIME' });
    if (this.state === 'fulltime') this.emit('fulltime');
  }

  /**
   * Blow up? Not while something is about to happen: the time is up once the
   * attack that is on has come to its end. That goes by what is going on, in
   * real seconds, and not by the clock, which flies in a short half.
   */
  timeUp() {
    if (this.added === null) return false;
    const minute = this.opts.halfSeconds / 45;
    if (this.clock - this.opts.halfSeconds - this.added * minute < 0) { this.push = null; return false; }
    const r = this.restart, team = r ? r.team : this.ball.owner?.team ?? this.lastOwnerTeam;
    if (r?.type === 'kickoff' || team === null || team === undefined) return true;
    // A corner, free kick or penalty is always taken, and seen through; so is a shot, with whatever comes off the keeper or the post.
    if (r && r.type !== 'throw') { this.push = null; return r.at.x * this.teams[team].attackDir <= 0; }
    if (this.time - Math.max(this.takenAt, this.lastKick.kind === 'shot' ? this.lastKick.time : -99) < 3 && !this.ball.owner?.holding) return false;
    return !this.attacking(team, r);
  }
  /**
   * Is this side going somewhere? In the last part of the pitch they are, for as
   * long as they get closer or have only just got there. Further back as long as
   * the ball keeps going forward, and in their own half only on a break: running
   * at a few defenders, or a long ball on its way over them.
   */
  attacking(team, r = null) {
    const { owner, pos, vel } = this.ball, dir = this.teams[team].attackDir;
    const at = (r ? r.at.x : pos.x) * dir, ahead = r || owner ? at : at + vel.x * dir; // a loose ball: where it is in a second
    if (this.push?.team !== team) this.push = { team, far: -HALF_L, time: this.time }; // somebody else's turn
    const { push } = this;
    if (r) push.time = this.time; else if (at > push.far + HALF_L * 0.03) { push.far = at; push.time = this.time; }
    if (ahead <= 0) {
      const theirs = this.teams[1 - team].players, back = theirs.filter((p) => p.role !== ROLE.GK && p.pos.x * dir > at).length;
      return !!owner && !owner.holding && at > -HALF_L * 0.5 && owner.vel.x * dir > 3 && back <= theirs.length / 3;
    }
    if (r) return at > HALF_L * 0.35; // a throw-in close to their goal
    return this.time - push.time < (at > HALF_L * 0.45 ? 10 : 5);
  }

  /** Is your side's shot on its way in, with nobody on it yet? */
  goingIn(teamId) {
    const k = this.lastKick;
    return !this.ball.owner && k.kind === 'shot' && k.player.team === teamId && this.ball.vel.x * this.teams[teamId].attackDir >= 2 && this.headedIn(teamId);
  }
  /** Will a loose ball go in where this team attacks, if everyone leaves it, whoever touched it last? */
  headedIn(teamId) {
    const b = this.ball, dir = this.teams[teamId].attackDir;
    if (b.vel.x * dir < 0.3) return false;
    const t = (HALF_L - b.pos.x * dir) / (b.vel.x * dir);
    if (t < 0) return Math.abs(b.pos.z) < GOAL_W / 2;
    for (let i = 0; i <= 30; i++) { // where it crosses the line, with bend and drag
      const at = this.predictBall(i / 10, tmpA);
      if (at.x * dir >= HALF_L) return Math.abs(at.z) < GOAL_W / 2 && at.y < GOAL_H;
    }
    return false;
  }

  stepPlayers(dt, frozen) {
    if (this.tick % 30 === 0) for (const { players } of this.teams) {
      const captain = players.find((p) => p.captain);
      for (const p of players) p.lift = captain && p !== captain && p.pos.distXZ(captain.pos) < LEADS ? 1.25 : 1;
    }
    for (const p of this.players) {
      if (frozen) { p.input.move.set(0, 0, 0); p.input.sprint = false; if (this.state === 'goal') revel(this, p); }
      const wasSliding = p.slide > 0;
      p.from.copy(p.pos);
      p.step(dt, this.ball.owner === p);
      if (wasSliding && p.slide <= 0) p.stun = !p.isHuman ? 0.45 * p.getUp : p.input.sprint ? 0 : (p.input.pressing ? 0.12 : 0.45) * p.getUp;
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
    // A bump by the fence must not put anyone through it.
    for (const p of ps) { p.pos.x = clamp(p.pos.x, -RUN_X, RUN_X); p.pos.z = clamp(p.pos.z, -RUN_Z, RUN_Z); }
  }

  // Keep the ball dead while the restart is set up; keep opponents back.
  holdRestart(dt) {
    const r = this.restart;
    const b = this.ball;
    b.vel.set(0, 0, 0);
    b.spin.set(0, 0, 0);
    b.pos.set(r.at.x, BALL_R, r.at.z);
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
    if (r.type === 'throw') { // on the line, the ball up in their hands
      const side = Math.sign(r.at.z), f = dirFromYaw(t.yaw, tmpB);
      t.pos.z = side * clamp(t.pos.z * side, HALF_W - 0.1, HALF_W + 0.05);
      b.pos.set(t.pos.x + f.x * 0.1, 2.04, side * Math.min(HALF_W - 0.05, side * (t.pos.z + f.z * 0.1)));
    }
    const minDist = r.type === 'throw' ? 2.5 : r.type === 'kickoff' ? CIRCLE_R : FK_DIST;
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
      // Opponents keep the full distance; your own side just leaves room to take it.
      const dd = p.pos.distXZ(r.at), room = p.team === r.team ? 3 : minDist;
      if (dd < room && !(r.type === 'penalty' && p.role === ROLE.GK)) {
        const nx = (p.pos.x - r.at.x) / (dd || 1), nz = (p.pos.z - r.at.z) / (dd || 1);
        p.pos.x = r.at.x + nx * room; p.pos.z = r.at.z + nz * room;
        p.pos.x = clamp(p.pos.x, -RUN_X, RUN_X); p.pos.z = clamp(p.pos.z, -RUN_Z, RUN_Z);
      }
    }
    if (r.type === 'penalty') {
      const gk = this.teams[1 - r.team].players[0];
      const gx = this.attackGoalX(r.team), edge = BOX_DEPTH + 0.4;
      gk.pos.x = gx - Math.sign(gx) * 0.25; // on the line, and between the posts
      gk.pos.z = clamp(gk.pos.z, -GOAL_W / 2 + 0.4, GOAL_W / 2 - 0.4);
      for (const p of this.players) { // nobody else in the box, you included
        if (p !== t && p !== gk && Math.abs(p.pos.x - gx) < edge && Math.abs(p.pos.z) < BOX_W / 2 + 0.4) p.pos.x = gx - Math.sign(gx) * edge;
      }
    }
    if (r.type === 'goalkick' && !this.cage) for (const h of this.people.filter((p) => p.team !== r.team)) {
      // The others run out of the box by themselves; you are walked out of it.
      const gx = this.goalX(r.team), out = BOX_DEPTH + 0.5 - Math.abs(h.pos.x - gx);
      if (out > 0 && Math.abs(h.pos.z) < BOX_W / 2 + 0.5) h.pos.x -= Math.sign(gx) * Math.min(7 * dt, out);
    }
    // Anyone held back is standing still, not running on the spot.
    for (const p of this.players) {
      const v = p.vel.lenXZ(), real = Math.hypot(p.pos.x - p.from.x, p.pos.z - p.from.z) / dt;
      if (real < v * 0.5) p.vel.scale(real / v);
    }
  }

  // ----------------------------------------------------------- ball control

  // `ball.owner` has it at their feet (or in hand); otherwise the closest foot gets it.
  controlBall(dt) {
    const b = this.ball;
    const o = b.owner;
    const up = this.flicked(dt), to = this.passTarget;
    // Offside is given as soon as they go for the ball.
    if (to && !o && this.offsideFlags.has(to) && to.pos.distXZ(b.pos) < 3.5 && this.time - this.lastKick.time > 0.4 && b.lastTouch?.team === to.team && this.checkOffside(to)) return;
    if (o && o.holding) {
      // goalkeeper carrying the ball in hands
      const f = dirFromYaw(o.yaw, tmpA);
      // Between the gloves: at the chest, or at the end of the arms while down from a dive.
      if (!o.stretch(tmpB, tmpC)) tmpC.set(o.pos.x + f.x * 0.4, 1.36 + o.pos.y, o.pos.z + f.z * 0.4);
      const k = 1 - Math.exp(-(dt || 1) * 16);
      b.pos.addScaled(o.vel, dt).addScaled(tmpC.sub(b.pos), k);
      b.pos.x = clamp(b.pos.x, 0.2 - HALF_L, HALF_L - 0.2); // a caught ball is not carried over the line
      b.pos.y = Math.max(b.pos.y, BALL_R);
      b.vel.copy(o.vel); b.vel.y = 0;
      b.spin.set(0, 0, 0);
      o.ai.hold = (o.ai.hold || 0) + dt;
      // keepers must stay in their box with the ball
      const gx = this.goalX(o.team);
      if (Math.abs(o.pos.x - gx) > BOX_DEPTH - 0.5) o.pos.x = gx + Math.sign(-gx) * (BOX_DEPTH - 0.5);
      if (dt) this.giveRoom(o);
      return;
    }
    if (o && (o.stun > 0 || o.slide > 0 || o.dive > 0 || o.pos.distXZ(b.pos) > 3.2)) b.owner = null;
    if (b.owner) { this.carryBall(b.owner, dt); return; }

    // Who can get a foot to the ball this tick? Closest foot wins.
    let best = null, bestD = 1e9;
    for (const p of this.players) {
      if (p.noTouch > 0 || p.stun > 0 || p.slide > 0 || p.dive > 0) continue;
      const foot = this.footDist(p);
      const keeperHands = p.role === ROLE.GK && this.inOwnBox(p);
      if (keeperHands && b.vel.len() > 13) continue; // a hard shot has to be saved, see keeperSaves
      if (p === up && (b.vel.y > 0 || b.pos.y > 0.34)) continue; // let it come down first
      const high = p === to && ['lob', 'clear'].includes(this.lastKick.kind); // a long ball meant for them: they have watched it all the way, and take it on the chest or at a stretch
      const reachY = (keeperHands ? 2.4 : up && p !== up ? 0.8 : high ? 1.7 : 1.3) + p.pos.y;
      if (foot < (high ? 1.3 : keeperHands ? 1.05 : 0.78) && b.pos.y < reachY) { // arms reach further than legs
        const score = foot - 0.1 * p.attrs.control - (high ? 0.6 : keeperHands ? 0.25 : 0); // the nearest foot, or the better touch if it is close
        if (score < bestD) { bestD = score; best = p; }
      }
    }
    if (best) this.receive(best);
  }

  /** Flick the ball up off your own foot, to volley it before it lands (or catch it again). */
  flickUp(p) {
    const b = this.ball, again = this.flick?.p === p && !b.owner; // keepy-uppy, once it is on its way down
    if (this.state !== 'play' || !p.onGround || p.stun > 0 || p.slide > 0) return false;
    if (again ? b.vel.y > 0 || b.pos.y > 0.95 : b.owner !== p || p.holding) return false;
    b.owner = null; p.skill = 0;
    b.vel.y = FLICK; b.spin.set(0, 0, 0);
    this.flick = { p, time: this.time };
    this.touch(p);
    p.kickKind = 'touch'; p.kickAnim = 0.5;
    this.emit('dribble', { player: p });
    return true;
  }
  /**
   * A skill move with the ball at your feet: 1 step-over, 2 roulette, 3 rainbow
   * flick, 4 drag-back; side: -1 left, 1 right. No luck in any of them. A step-over makes
   * whoever is in front easier to send the wrong way with a cut right after it
   * (yourCut), a roulette keeps your body between them and the ball, and a
   * rainbow lifts it over them, for whoever gets there first. A drag-back stops
   * you dead with the ball under your sole: whoever comes running at you runs past.
   */
  skill(p, kind, side) {
    const b = this.ball, since = this.time - (p.skillAt ?? -9);
    if (!SKILL_TIME[kind] || this.state !== 'play' || b.owner !== p || p.holding || p.skill !== 0 || since < 0.8 || !this.canFall(p)) return false;
    p.skillKind = kind; p.skill = (side < 0 ? -1 : 1) * SKILL_TIME[kind]; p.skillAt = this.time;
    p.touchCd = kind === 3 ? 0 : SKILL_TIME[kind];
    if (p.isHuman) p.spend('tackle');
    if (kind === 1 && p.isHuman && since > 1.2) { // again and again fools nobody
      for (const q of this.opponents(p.team)) if (q.pos.distXZ(p.pos) < 4 && this.inView(p, q) > 0.15 && this.canFall(q)) q.sold = { by: p, until: this.time + SKILL_TIME[1] + 0.9 };
    }
    const ahead = kind < 3 ? [] : this.opponents(p.team).filter((q) => q.pos.distXZ(p.pos) < 3.6 && this.inView(p, q) > 0.4 && this.canFall(q));
    if (kind === 4) {
      for (const q of ahead) { // too fast to stop: that is about when you do it
        const dx = p.pos.x - q.pos.x, dz = p.pos.z - q.pos.z, on = (q.vel.x * dx + q.vel.z * dz) / (Math.hypot(dx, dz) || 1);
        if (on > 2.5) { q.noTouch = Math.max(q.noTouch, 1.1); q.tackleCd = Math.max(q.tackleCd, 1.3); q.sold = { by: p, until: this.time + 1.3 }; }
      }
      p.vel.x *= 0.25; p.vel.z *= 0.25;
    }
    if (kind === 3) {
      const f = dirFromYaw(p.yaw, tmpA), on = clamp((p.vel.x * f.x + p.vel.z * f.z) * (p.input.sprint ? 1.12 : 1), 3.6, 7.4); // so that you can get there first
      b.owner = null;
      b.pos.set(p.pos.x - f.x * 0.15, BALL_R + 0.1, p.pos.z - f.z * 0.15); b.prev.copy(b.pos); // up off the heels
      b.vel.set(f.x * on, RAINBOW, f.z * on); b.spin.set(0, 0, 0);
      this.flick = { p, time: this.time };
      this.touch(p);
      for (const q of ahead) { q.noTouch = Math.max(q.noTouch, 1.3); q.tackleCd = Math.max(q.tackleCd, 1.3); } // they watch it go over, and have to turn
    }
    this.emit('dribble', { player: p });
    return true;
  }
  /** Is their rainbow flick on its way? */
  overhead(p) { return p.skillKind === 3 && p.skill !== 0; }
  /** Who has the ball up in the air off their own foot, if anyone. It goes along with them. */
  flicked(dt) {
    const f = this.flick, b = this.ball;
    if (!f) return null;
    const { p } = f, over = this.overhead(p); // a rainbow flick goes its own way
    if (b.owner || b.lastTouch !== p || p.stun > 0 || p.slide > 0 || this.time - f.time > (over ? 1.6 : 1.3) || p.pos.distXZ(b.pos) > (over ? 7 : 1.6)) { this.flick = null; return null; }
    if (dt && !over) {
      const to = dirFromYaw(p.yaw, tmpA);
      b.vel.x = p.vel.x + (p.pos.x + to.x * 0.55 - b.pos.x) * 12; b.vel.z = p.vel.z + (p.pos.z + to.z * 0.55 - b.pos.z) * 12;
    }
    return p;
  }

  // The ball stays just in front of the dribbler's feet
  // until it is kicked or tackled away.
  carryBall(p, dt) {
    const b = this.ball;
    const f = dirFromYaw(p.yaw, tmpA);
    const sp = p.vel.lenXZ();
    p.touchCd = Math.max(0, (p.touchCd || 0) - dt);
    if (this.spunOff(p, sp, dt)) return;
    if (dt) { this.dodge(p, sp, dt); this.goRound(p, sp, dt); }
    // A good touch keeps it close; a poor one lets it run further ahead at speed.
    const loose = clamp(0.9 - p.attrs.control, 0, 0.5), ahead = p.input.closeControl ? 0.42 : 0.48 + Math.min(0.2, sp * 0.025) + loose * Math.min(1, sp / 7) * 0.55;
    if (p.skill !== 0 && (p.skillKind === 2 || p.skillKind === 4)) this.shield(p, f);
    const ex = p.pos.x + f.x * ahead - b.pos.x, ez = p.pos.z + f.z * ahead - b.pos.z;
    const grip = 18 - loose * 14;
    b.vel.x = p.vel.x + ex * grip; b.vel.z = p.vel.z + ez * grip;
    b.spin.set(0, 0, 0);
    if (b.lastTouch !== p) this.touch(p);
    if (sp > 1 && p.touchCd <= 0) {
      p.touchCd = 2.4 / (sp + 2);
      if (p.kickAnim <= 0) p.kickKind = 'touch';
      p.kickAnim = Math.max(p.kickAnim, 0.3);
      p.kickSide = -p.kickSide || 1;
      this.emit('dribble', { player: p });
    }
  }

  /** In a roulette the ball goes round on the far side of whoever is nearest: that way, into `out`. */
  shield(p, out) {
    let near = 3;
    for (const q of this.opponents(p.team)) {
      const dx = p.pos.x - q.pos.x, dz = p.pos.z - q.pos.z, d = Math.hypot(dx, dz);
      if (d < near && d > 0.01) { near = d; out.set(dx / d, 0, dz / d); }
    }
  }

  /** How much `q` is in front of where `p` is looking: 1 straight ahead, 0 beside, -1 behind. */
  inView(p, q) {
    const dx = q.pos.x - p.pos.x, dz = q.pos.z - p.pos.z, f = dirFromYaw(p.yaw, tmpB);
    return (dx * f.x + dz * f.z) / (Math.hypot(dx, dz) || 1);
  }
  /** Someone in front of you runs one way, you cut, and they have to turn right back: they slip, and their ankles go. A keeper steps to and fro all the time: only at a real run. */
  wrongFoot(p, dt) {
    const k = Math.min(1, dt / 0.3), cut = p.isHuman && this.time - (p.cutAt ?? -9) < 0.8;
    for (const q of this.opponents(p.team)) {
      const w = q.swerve, gk = this.steady(q), ran = w.lenXZ(), now = q.vel.lenXZ(), back = w.x * q.vel.x + w.z * q.vel.z < -0.1 * ran * now;
      w.x += (q.vel.x - w.x) * k; w.z += (q.vel.z - w.z) * k;
      if (cut && back && ran > (gk ? 2.6 : 0.9) && now > (gk ? 1.3 : 0.5) && q.pos.distXZ(p.pos) < (gk ? 2.8 : 4.3) && this.canFall(q) && this.inView(p, q) > 0.15) return this.breakAnkles(q, p);
    }
  }
  /** Keepers stay on their feet better on the full pitch: it takes a very good cut. In the cage they are like everybody else. */
  steady(q) { return q.role === ROLE.GK && !this.cage; }
  canFall(q) { return !(q.stun > 0 || q.slide > 0 || q.dive > 0) && q.onGround; }
  /** A sharp cut at speed right in front of someone: a good enough one and their legs go the wrong way. */
  dodge(p, sp, dt) {
    this.wrongFoot(p, dt);
    const w = p.swerve, k = Math.min(1, dt / 0.16), l = w.lenXZ();
    w.x += (p.vel.x - w.x) * k; w.z += (p.vel.z - w.z) * k;
    if (p.skillKind === 4 && p.skill !== 0) { w.copy(p.vel); return; } // stopping dead and turning back is no cut
    if (p.isHuman) { this.yourCut(p, sp, l); return; }
    if (sp < 3 || l < 3 || this.time < (p.cutAt ?? -9) + 0.9) return;
    const angle = turnOf(w.x / l, w.z / l, p.vel, sp);
    if (angle < 0.7) return;
    p.cutAt = this.time;
    // In front of them, where they were heading: the one most in the way first. Never someone behind.
    const ahead = (q) => { const dx = q.pos.x - p.pos.x, dz = q.pos.z - p.pos.z; return (dx * w.x + dz * w.z) / (Math.hypot(dx, dz) * l || 1); };
    for (const q of this.opponents(p.team).filter((o) => ahead(o) > 0.5).sort((a, b) => ahead(b) - ahead(a))) {
      const you = q.isHuman, d = q.pos.distXZ(p.pos);
      const lunged = you && this.time - (q.lungedAt ?? -9) < 0.6 && q.trip <= 0 && q.slide <= 0 && q.onGround;
      if (!(lunged || this.canFall(q)) || d > (you ? 3.2 : 2.7) || this.inView(p, q) < (you ? -0.5 : 0.15)) continue;
      // You: standing off keeps you up; running right at them, or a tackle that missed, does not.
      const rush = you ? clamp(-(q.vel.x * (q.pos.x - p.pos.x) + q.vel.z * (q.pos.z - p.pos.z)) / (d || 1) / 6, 0, 1) * 0.35 + (lunged ? 0.3 : 0) - 0.06 : 0;
      const wrong = Math.max(0, (q.vel.x * w.x + q.vel.z * w.z) / l) / 8; // running along with the feint
      if ((angle - 0.7) * 0.25 + wrong * 0.3 + rush < (you ? 0.15 : this.steady(q) ? 0.42 : 0.3)) continue; // no luck either
      this.breakAnkles(q, p);
      return;
    }
  }
  /**
   * Yours is down to you: how far you turn (30 degrees at least), how close to
   * them, how fast you came, and whether you caught them off balance. No
   * luck, and it is the same whichever player you are.
   */
  yourCut(p, sp, l) {
    const w = p.swerve, go = p.input.move, steer = go.lenXZ();
    const turned = (x, z) => Math.min(turnOf(x, z, p.vel, sp), turnOf(x, z, go, steer)); // where you steer, not where a bump sends you
    if (steer < 0.1) return;
    if (!p.feint || this.time > p.feint.until) {
      p.feint = null;
      if (sp < 1.8 || l < 1.8 || this.time < (p.cutAt ?? -9) + 0.35 || turned(w.x / l, w.z / l) < Math.PI / 6) return;
      p.cutAt = this.time;
      p.feint = { until: this.time + 0.25, x: w.x / l, z: w.z / l, speed: l }; // a moment to finish the turn
    }
    const c = p.feint, sharp = clamp((turned(c.x, c.z) - Math.PI / 6) / (Math.PI / 4), 0, 1), pace = clamp((c.speed - 1.8) / 4, 0, 1);
    let best = null, most = 0;
    for (const q of this.opponents(p.team)) {
      const dx = q.pos.x - p.pos.x, dz = q.pos.z - p.pos.z, d = Math.hypot(dx, dz);
      if (d > 4 || dx * c.x + dz * c.z < 0.5 * d || this.inView(p, q) < -0.1) continue; // in your way, never behind you
      const lunged = this.time - (q.lungedAt ?? -9) < 0.6 && q.trip <= 0 && q.slide <= 0 && q.onGround; // went for the ball and missed: off balance
      if (!lunged && !this.canFall(q)) continue;
      if (q.beaten?.by === p && this.time - q.beaten.behind < 0.8) continue; // chasing you until just now: turning round to them doesn't count
      const wrong = clamp((q.vel.x * c.x + q.vel.z * c.z) / 6, 0, 1); // running along with the feint
      const how = 0.35 * sharp + 0.3 * clamp((4 - d) / 2, 0, 1) + 0.15 * pace + 0.2 * wrong + (lunged ? 0.3 : 0) + (q.sold?.by === p && this.time < q.sold.until ? 0.15 : 0);
      if (how > (this.steady(q) ? 0.74 : 0.67) && how > most) { most = how; best = q; }
    }
    if (best) { p.feint = null; this.breakAnkles(best, p); }
  }
  breakAnkles(q, by) {
    q.stun = q.trip = TRIP_TIME; q.tackleCd = Math.max(q.tackleCd, TRIP_TIME + 0.2);
    if (this.dancing?.team !== by.team) this.dancing = { team: by.team, times: 0 };
    this.emit('ankles', { player: q, by, times: ++this.dancing.times });
  }
  /** Someone in front is right on you, you spin and go round them: they can't turn that fast. */
  goRound(p, sp, dt) {
    const fade = 1 - Math.min(1, dt / 1.1), ease = p.isHuman ? 0.65 : 1;
    for (const q of this.opponents(p.team)) {
      const dx = p.pos.x - q.pos.x, dz = p.pos.z - q.pos.z, side = Math.atan2(dz, dx);
      if (Math.hypot(dx, dz) > (p.isHuman ? 3.4 : 2.6) || !this.canFall(q)) { q.beaten = null; continue; }
      if (q.beaten?.by !== p) q.beaten = { by: p, side, near: 0, round: 0, turn: 0, front: -9, behind: -9 };
      const g = q.beaten, seen = this.inView(p, q), more = this.steady(q) ? 1.6 : 1; // a keeper you have to go much further round
      if (seen < -0.35) g.behind = this.time; // chasing you: turning round to them doesn't count
      if (-(dx * p.vel.x + dz * p.vel.z) > 0.6 * sp * Math.hypot(dx, dz)) g.front = this.time; // you were going at them
      g.near += dt; g.turn = g.turn * fade + p.turning; g.round = g.round * fade + angleDiff(g.side, side); g.side = side;
      if (g.near < 0.25 * more || sp < 2 || g.turn < 1.2 * ease * more || Math.abs(g.round) < ease * more || this.time - g.front > 0.9 || this.time - g.behind < 1.5 || seen < -0.2) continue;
      q.beaten = null;
      this.breakAnkles(q, p);
    }
  }

  /** Turning too much or too sharply for their control: the ball gets away. Closer control and less speed help. */
  spunOff(p, sp, dt) {
    const b = this.ball, turn = b.lastTouch === p && this.carried === p ? Math.abs(angleDiff(p.carryYaw, p.yaw)) : 0;
    if (this.carried !== p) { this.carried = p; p.turned = 0; }
    p.carryYaw = p.yaw; p.turning = turn;
    p.turned = p.turned * (1 - Math.min(1, dt / 0.6)) + turn;
    const limit = (1.6 + 9 * Math.max(0, p.attrs.control - 0.5)) * (1 - 0.25 * Math.min(1, sp / 8)) * (p.input.closeControl ? 1.5 : 1) * (p.isHuman ? 1 : 1.3);
    if (p.turned < limit || p.skill !== 0) return false; // never in the middle of a skill move
    p.turned = 0; p.noTouch = 0.4;
    b.owner = null;
    // It rolls on the way it was going, away from the feet.
    const dx = b.pos.x - p.pos.x, dz = b.pos.z - p.pos.z, d = Math.hypot(dx, dz) || 1, on = 1.8 + sp * 0.35;
    b.vel.set(p.vel.x * 0.5 + (dx / d) * on, 0, p.vel.z * 0.5 + (dz / d) * on);
    this.emit('spill', { player: p });
    return true;
  }

  // Distance from the ball to the player's reach zone (feet slightly ahead).
  footDist(p) {
    const b = this.ball;
    const f = dirFromYaw(p.yaw, tmpB);
    return Math.hypot(b.pos.x - (p.pos.x + f.x * 0.3), b.pos.z - (p.pos.z + f.z * 0.3));
  }

  inOwnBox(p, pos = p.pos) {
    const gx = this.goalX(p.team);
    return Math.abs(pos.x - gx) < BOX_DEPTH && Math.abs(pos.z) < BOX_W / 2;
  }

  // First touch: under control at once, unless it comes too fast for the
  // player's control.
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
    const { control } = p.attrs;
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
    if (this.passTarget === p) this.passTarget = null;
    b.owner = p; this.carried = null;
    if (b.pos.y > 0.5) b.vel.y = 0.8; // off the chest or thigh
    p.touchCd = 0;
    this.carryBall(p, 0);
    this.emit('touch', { player: p, strength: rel });
  }

  touch(p) {
    const before = this.ball.lastTouch;
    if (before && before !== p) this.fedBy = { player: before, name: before.name, time: this.time }; // an assist, if a goal comes of it
    this.ball.lastTouch = p; this.ball.slow = 0;
    this.touched[p.team] = { player: p, time: this.time };
  }

  looseBall(tackler, strength) {
    const b = this.ball;
    const o = b.owner;
    b.owner = null;
    tmpA.copy(b.pos).sub(tackler.pos); tmpA.y = 0; tmpA.normalize();
    b.vel.set(tmpA.x * (3 + strength * 4) + tackler.vel.x * 0.25, 0.4, tmpA.z * (3 + strength * 4) + tackler.vel.z * 0.25); // the way they came in
    if (o) { o.noTouch = 0.45; o.stun = Math.max(o.stun, 0.25); }
    this.touch(tackler);
    tackler.noTouch = 0.12;
    this.tackled(tackler, o);
  }
  /** by, off: is that someone you (or a friend) play as? */
  tackled(p, from, slide = false) { if (this.opts.referee && from && from.team !== p.team) this.clash = { time: this.time, by: p, on: from, at: from.pos.clone() }; this.emit('tackle', { player: p, from: from || null, by: this.people.includes(p), off: this.people.includes(from), slide }); }

  // ---------------------------------------------------------------- offside
  // When a pass is played, flag attackers ahead of both the ball and the
  // second-last defender in the opponent half.
  snapshotOffside(kicker) {
    this.offsideFlags.clear();
    this.nearLine = new Map(); // attackers about level with it
    if (this.cage || this.opts.practice) return; // no offside
    const dir = this.teams[kicker.team].attackDir;
    const opp = this.opponents(kicker.team).map((p) => p.pos.x * dir).sort((a, b) => b - a);
    const line = Math.max(opp[1], 0);
    const ballX = this.ball.pos.x * dir;
    for (const p of this.teams[kicker.team].players) {
      if (p === kicker) continue;
      const x = p.pos.x * dir;
      if (x <= ballX + 0.3) continue;
      if (x > line + 0.3) this.offsideFlags.add(p);
      if (x > line - 15) this.nearLine.set(p, { time: this.time, line: line * dir, over: x - line, at: p.pos.clone() });
    }
  }

  checkOffside(p) {
    if (!this.offsideFlags.size && !this.nearLine?.size) return false;
    const near = this.nearLine?.get(p), lt = this.ball.lastTouch;
    this.nearLine?.clear();
    if (lt && lt.team !== p.team) { this.offsideFlags.clear(); return false; }
    const missed = closeCall(this, p, near, this.offsideFlags.has(p));
    if (this.offsideFlags.has(p) && !missed) {
      this.offsideFlags.clear();
      if (this.opts.referee) { this.incident = { kind: 'offside', time: this.time, on: p, at: near?.at || p.pos.clone(), flag: !near || near.over > 1 }; return false; } // the linesman only sees the clear ones
      this.emit('whistle', {});
      const at = new V3(p.pos.x, 0, clamp(p.pos.z, -HALF_W + 1, HALF_W - 1));
      const give = () => { this.emit('toast', { text: 'OFFSIDE' }); this.award('freekick', 1 - p.team, at); };
      if (!offsideCheck(this, p, near, give)) give(); // nobody hears "offside" while it is still being checked
      return true;
    }
    this.offsideFlags.clear();
    return false;
  }

  // ------------------------------------------------------------------ kicks
  canReach(p) {
    const b = this.ball;
    if (b.owner === p && p.holding) return 'foot';
    if (b.owner && b.owner.holding) return null;
    if (p.stun > 0 || p.dive > 0 || p.noTouch > 0) return null; // noTouch: just kicked it
    const d = p.pos.distXZ(b.pos);
    if (this.footDist(p) < 0.95 && b.pos.y < (this.flick?.p === p ? 1.4 : 1.0) + p.pos.y) return 'foot';
    if (d < 0.75 && b.pos.y >= 1.0 + p.pos.y && b.pos.y < HEAD_H + 0.35 + p.pos.y) return 'head';
    return null;
  }

  /** The physics of a kick from `from`, before human error: speed, angles, spin. */
  strike(p, spec, from, reach) {
    const a = p.attrs;
    const power = clamp(spec.power ?? 0.6, 0, 1);
    const curl = clamp(spec.curl || 0, -1, 1), bend = curl * clamp(1 + 1.5 * (a.curl - 0.8), 0.45, 1.3); // bend: how much of it they get out of the ball
    const target = spec.target.clone();
    const dx = target.x - from.x, dz = target.z - from.z;
    let dist = Math.hypot(dx, dz) || 1;
    let hx = dx / dist, hz = dz / dist;
    const kind = this.state === 'restart' && this.restart.type === 'throw' ? 'throw' : spec.kind;
    const header = reach === 'head';
    const sprinting = p.input.sprint && p.vel.lenXZ() > 6;
    const volley = !header && from.y > 0.35 && this.ball.owner !== p, own = volley && this.flick?.p === p; // own: you set it up yourself

    let speed, elev, spin = new V3(), grip;
    // Accuracy model: base skill error, overpowering, sprinting, volleys.
    const skill = kind === 'shot' ? a.shot : a.pass;
    let err = (0.012 + (1 - skill) * 0.05) * (1 + (sprinting ? 0.6 : 0) + (own ? 0.3 : volley ? 0.8 : 0) + (header ? 0.5 : 0));
    let elevBias = 0;

    if (header) {
      speed = 7 + 11 * power;
      elev = solveElevation(from, target, speed);
      if (elev === null) elev = 0.35;
      elev = Math.min(elev, 0.45);
    } else if (kind === 'shot') {
      speed = (11 + 22 * power) * (0.85 + 0.15 * a.shot) * (own ? 1.12 : 1);
      err *= 1 + Math.max(0, power - 0.82) * 5;
      elevBias = Math.max(0, power - 0.88) * 0.25 * (1.2 - a.shot);
      const right = new V3(-hz, 0, hx); // +90deg yaw = player's right
      spin.copy(right).scale(-power * 25); // topspin (dips)
      spin.y = -bend * (p.isHuman ? 130 : 55);
      elev = solveElevation(from, target, speed, spin);
      if (elev === null) elev = 0.6;
      if (curl && !p.isHuman) {
        // Compensate yaw a little so curl bends back toward the aim point.
        const ang = Math.atan2(hz, hx) - bend * 0.06 * Math.min(dist, 30) / 30;
        hx = Math.cos(ang); hz = Math.sin(ang);
      }
    } else if (kind === 'pass') {
      if (spec.receiver && !spec.exact) {
        const r = spec.receiver;
        const lead = dist / (p.isHuman ? 20 : 15);
        target.set(r.pos.x + r.vel.x * lead * 0.9, 0, r.pos.z + r.vel.z * lead * 0.9);
        dist = Math.hypot(target.x - from.x, target.z - from.z) || 1;
        hx = (target.x - from.x) / dist; hz = (target.z - from.z) / dist;
      }
      // Your own low kicks are struck firmly, even on a tap.
      const arrive = p.isHuman ? 8 + 11 * power : 3 + 9 * power;
      speed = Math.min(34, Math.sqrt(arrive * arrive + 2 * (BALL_ROLL_DECEL + 0.6) * dist) * 1.04);
      if (spec.exact ? spec.open : !spec.receiver) speed = p.isHuman ? 13 + 20 * power : 7 + 18 * power;
      elev = from.y > 0.3 ? -0.05 : curl && p.isHuman ? 0 : 0.02;
      spin.y = -bend * (p.isHuman ? 130 : 20);
      if (curl && p.isHuman) grip = 2.3; // yours bend properly along the ground
    } else {
      // lob / cross / clearance / throw: lofted ball that lands on target
      if (spec.receiver && !spec.exact) {
        const r = spec.receiver;
        const lead = 0.9 + dist / 25;
        target.set(r.pos.x + r.vel.x * lead, 0, r.pos.z + r.vel.z * lead);
        dist = Math.hypot(target.x - from.x, target.z - from.z) || 1;
        hx = (target.x - from.x) / dist; hz = (target.z - from.z) / dist;
      }
      elev = kind === 'throw' ? 0.5 : kind === 'clear' ? 0.75 : 0.42 + 0.2 * (1 - power);
      // Range equation with drag fudge
      speed = Math.sqrt((G * dist) / Math.sin(2 * elev)) * (1 + 0.0055 * dist);
      if (kind === 'throw') { speed = Math.min(speed, 15); }
      speed = Math.min(speed, 32);
      const right = new V3(-hz, 0, hx);
      spin.copy(right).scale(8); // backspin, lets it hang
      spin.y = -bend * (p.isHuman ? 90 : 30);
      err *= 1.2;
    }
    let yaw = Math.atan2(hz, hx);
    // Your curled kicks start out wide and bend back to where you aimed.
    if (curl && p.isHuman && !header) {
      let t = dist / (speed * Math.cos(elev)), turn = 0.5 * BALL_MAGNUS * spin.y * t;
      if (kind === 'pass') { // on grass the spin grips less and soon dies (see Ball.step)
        t *= 1.2;
        turn = BALL_MAGNUS * grip * spin.y * (1 / 2.5 - (1 - Math.exp(-2.5 * t)) / (6.25 * t));
      }
      yaw += turn;
    }
    const k = { kind, header, volley, speed, elev, elevBias, yaw, spin, grip, err };
    if (spec.exact) this.aimTrue(k, from, target);
    return k;
  }

  /**
   * Correct a kick until the ball really goes through `target` (a lob: comes
   * down on it), by trying it out: curl, drag and dip included. No luck involved.
   */
  aimTrue(k, from, target) {
    k.err = k.elevBias = 0;
    if (k.grip) k.elev = Math.min(k.elev, 0);
    const b = this.aimBall || (this.aimBall = new Ball());
    const x0 = from.x, y0 = k.kind === 'throw' ? 2 : Math.max(from.y, BALL_R), z0 = from.z;
    const dist = Math.hypot(target.x - x0, target.z - z0), want = Math.atan2(target.z - z0, target.x - x0);
    if (dist < 0.5) return;
    const lofted = !k.header && k.kind !== 'shot' && k.kind !== 'pass';
    let best = null, least = Infinity;
    for (let n = 0; n < 8; n++) {
      b.pos.set(x0, y0, z0); b.prev.copy(b.pos); b.owner = null;
      launch(b, k, k.yaw, k.elev);
      let there = false;
      for (let i = 0; i < 480 && !there; i++) {
        b.step(SIM_DT);
        there = lofted ? b.pos.y <= BALL_R + 0.01 : Math.hypot(b.pos.x - x0, b.pos.z - z0) >= dist;
        if (!there && b.vel.lenXZ() < 0.5) break;
      }
      b.events.length = 0;
      const d = Math.hypot(b.pos.x - x0, b.pos.z - z0), side = angleDiff(Math.atan2(b.pos.z - z0, b.pos.x - x0), want);
      const up = k.kind === 'shot' && !k.header && there ? target.y - b.pos.y : 0;
      const miss = Math.abs(side) * dist + Math.abs(up) + (lofted ? Math.abs(d - dist) : 0);
      if (miss < least) { least = miss; best = [k.yaw, k.elev, k.speed]; }
      if (miss < 0.02) break;
      k.yaw += side;
      if (up) k.elev = clamp(k.elev + up / dist, -0.18, 0.7);
      if (lofted) k.speed = Math.min(k.kind === 'throw' ? 15 : 32, k.speed * Math.sqrt(dist / Math.max(d, 0.5)));
    }
    [k.yaw, k.elev, k.speed] = best;
  }

  /** Where the ball would go if `p` kicked it now, struck cleanly: points up to where it lands. */
  previewKick(p, spec, out) {
    const reach = this.state === 'restart' ? 'foot' : this.canReach(p), b = this.pathBall || (this.pathBall = new Ball());
    if (reach) b.pos.copy(this.ball.pos);
    else b.pos.copy(p.pos).addScaled(dirFromYaw(p.yaw), 0.5); // waiting for it: as if it were at their feet
    if (p.holding) b.pos.y = 1;
    b.pos.y = Math.max(b.pos.y, BALL_R);
    const k = this.strike(p, spec, b.pos, reach || 'foot');
    if (k.kind === 'throw') b.pos.y = 2;
    launch(b, k, k.yaw, k.elev + k.elevBias);
    b.prev.copy(b.pos); b.owner = null;
    const x0 = b.pos.x, z0 = b.pos.z, r = spec.receiver;
    const reachD = k.kind === 'pass' && spec.exact && !spec.open ? Math.hypot(spec.target.x - x0, spec.target.z - z0) : k.kind === 'pass' && r && !spec.exact ? Math.hypot(r.pos.x - x0, r.pos.z - z0) : k.kind === 'pass' ? 30 : Infinity;
    out.length = 0;
    out.push(b.pos.clone());
    let high = false;
    for (let i = 1; i <= 600; i++) { // five seconds at most
      b.step(SIM_DT);
      high ||= b.pos.y > 0.5;
      const down = high && b.pos.y <= BALL_R + 0.01;
      const end = down || b.events.length > (high ? 0 : 99) || Math.abs(b.pos.x) > HALF_L + 0.3 || Math.hypot(b.pos.x - x0, b.pos.z - z0) > reachD || b.vel.lenXZ() < 2;
      if (end || i % 4 === 0) out.push(b.pos.clone());
      const over = Math.hypot(b.pos.x - x0, b.pos.z - z0) - reachD;
      if (over > 0) out.at(-1).addScaled(b.vel, -over / Math.max(b.vel.lenXZ(), 1)); // stop right on the spot
      if (end) break;
    }
    b.events.length = 0;
    return out;
  }

  /**
   * Execute a kick. spec: { kind: 'shot'|'pass'|'lob'|'clear', power 0..1,
   *   target: V3 (aim point), receiver?: Player, curl: -1..1,
   *   exact?: goes precisely to target, open?: a direction, no particular distance }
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
    const from = b.pos;
    const { kind, header, speed, spin, grip, err, elevBias, ...k } = this.strike(p, spec, from, reach);
    if (kind === 'throw') b.pos.y = 2.0;

    // Apply error
    // Yours goes where the line said. The computer's players aren't perfect: that is what their shooting and passing are for.
    const off = p.isHuman ? 0 : err;
    const yaw = k.yaw + (this.rng() - 0.5) * 2 * off;
    let elev = k.elev + (this.rng() - 0.5) * 2 * off * 0.7 + elevBias;
    if (grip) elev = Math.min(elev, 0); // a curled low pass stays on the grass
    launch(b, { speed, spin, grip }, yaw, elev);
    b.owner = null;
    if (b.pos.y < BALL_R) b.pos.y = BALL_R;

    p.skill = 0;
    p.noTouch = spec.receiver && spec.receiver !== p ? 0.8 : 0.28; // a pass is for somebody else: they don't take it back at once
    p.kickAnim = 1;
    p.kickKind = header ? 'header' : k.volley && kind === 'shot' ? 'volley' : kind;
    this.flick = null;
    p.kickSide = this.rng() < 0.75 ? 1 : -1;
    this.touch(p);
    if (isRestart && ['throw', 'corner', 'goalkick'].includes(this.restart.type)) { this.offsideFlags.clear(); this.nearLine?.clear(); } // never offside from these
    else this.snapshotOffside(p);
    this.played[p.team] = this.time;
    this.lastKick = { time: this.time, player: p, kind: header ? 'header' : kind, speed, shot: kind === 'shot', volley: k.volley, set: isRestart ? this.restart.type : null, from: Math.hypot(this.attackGoalX(p.team) - b.pos.x, b.pos.z) };
    this.passTarget = spec.receiver || null;
    if (kind === 'shot') {
      if (!this.shootout) this.stats[p.team].shots++;
      this.emit('shot', { player: p, speed });
    } else if (spec.receiver) this.stats[p.team].passes++;
    this.emit('kick', { player: p, strength: speed, kind, volley: k.volley, header });

    if (isRestart) {
      this.fedBy = null;
      if (['corner', 'freekick', 'penalty'].includes(this.restart.type)) this.takenAt = this.time;
      this.freeKick = this.restart.type === 'freekick' ? { team: p.team, time: this.time } : null;
      this.state = 'play';
      this.stateTime = 0;
      this.restart = null;
    }
    return true;
  }

  /**
   * How well `p` stands to take the ball off `o`, `d` from it: no dice. Close to
   * the ball, from the front and with a good defender it works; close control, a
   * roulette or your back to them keeps it. While you hold Pressure, every
   * team-mate right there with you makes it easier. More than 0: they get it.
   */
  duel(p, o, d) {
    const of = dirFromYaw(o.yaw, tmpA);
    tmpB.copy(p.pos).sub(o.pos); tmpB.y = 0; tmpB.normalize();
    const behind = of.dot(tmpB) < -0.4;
    const edge = 0.52 + 0.6 * (p.attrs.defend - onBall(o)) - (behind ? 0.2 : 0) - (o.input.closeControl ? 0.12 : 0) - ([2, 4].includes(o.skillKind) && o.skill !== 0 && !behind ? 0.3 : 0) - (d - 0.8) * 0.3;
    const hunt = this.hunting(p.team);
    let mates = 0;
    if (hunt) for (const q of this.teams[p.team].players) if (q !== p && q.stun <= 0 && q.role !== ROLE.GK && q.pos.distXZ(o.pos) < 2.4) mates++;
    return { behind, edge: edge + Math.min(mates, 2) * 0.1 - (p.isHuman ? 0.32 : hunt ? 0.38 : 0.5) }; // yours get a helping hand
  }

  // Standing tackle (or poke at a loose ball).
  tackle(p) {
    if (p.tackleCd > 0 || p.stun > 0 || p.slide > 0) return false;
    p.tackleCd = 0.9;
    p.kickAnim = 0.8;
    p.kickKind = 'tackle';
    const b = this.ball;
    p.kickSide = Math.cos(p.yaw) * (b.pos.z - p.pos.z) - Math.sin(p.yaw) * (b.pos.x - p.pos.x) >= 0 ? 1 : -1; // the foot nearest to it
    const o = b.owner;
    const d = p.pos.distXZ(b.pos);
    if (!o) {
      if (d < TACKLE && b.pos.y < 0.8) { this.looseBall(p, 0.6); return true; }
      return false;
    }
    if (o.team !== p.team && o.holding === true && d < TACKLE) { this.foul(p, o, { hadBall: true }); return false; } // the ball is in the keeper's hands
    if (o.team === p.team || o.holding) return false;
    p.spend('tackle', this.cage ? CAGE_TACKLE : 1);
    if (d > TACKLE) return false;
    const { behind: fromBehind, edge } = this.duel(p, o, d), rush = Math.hypot(p.vel.x - o.vel.x, p.vel.z - o.vel.z);
    if (edge > 0) {
      if (edge > 0.1) { b.owner = p; this.touch(p); o.stun = 0.4; o.noTouch = 0.5; this.tackled(p, o); } // clean
      else this.looseBall(p, 0.7);
      if (fromBehind) this.missed = { team: p.team, time: this.time, player: o, at: o.pos.clone(), foul: rush > 4.5 }; // did nobody see that?
      return true;
    }
    if (!fromBehind) p.lungedAt = this.time;
    p.stun = p.isHuman && p.input.sprint ? 0 : 0.45 * p.getUp; // holding Sprint you run straight on
    if (!this.cage && (fromBehind ? rush > (this.opts.referee ? 1.2 : 3.5) : this.opts.referee && rush > 5)) this.foul(p, o, { hadBall: true });
    return false;
  }

  slideTackle(p) {
    if (!p.startSlide()) return false;
    p.spend('slide', this.cage ? CAGE_TACKLE : 1);
    p.ai.slideTouched = false;
    p.ai.slideFouled = false;
    return true;
  }

  checkSlides() {
    const b = this.ball;
    for (const p of this.players) {
      if (p.slide <= 0) continue;
      const f = dirFromYaw(p.yaw, tmpA);
      // The leg along the ground: how far something is from it.
      const off = (at) => distToSegment(at.x, at.z, p.pos.x, p.pos.z, p.pos.x + f.x * 0.85, p.pos.z + f.z * 0.85);
      // A foot on the ball always sends it away, whoever slides. Good defenders reach further; a cut or a
      // skill move at the right moment takes the ball out of reach, but not off the end of the boot.
      const o = b.owner, skips = o && o.team !== p.team ? (this.time - (o.cutAt ?? -9) < 0.4 ? 0.25 : 0) + (o.skill !== 0 ? 0.2 : 0) + (o.input.closeControl ? 0.07 : 0) : 0;
      if (!p.ai.slideTouched && b.pos.y < 0.6 && off(b.pos) < Math.max(0.34, 0.32 + 0.35 * p.attrs.defend + (p.isHuman ? 0.15 : 0) - skips) && !(o && o.holding)) {
        p.ai.slideTouched = true;
        b.owner = null;
        const away = Math.max(7, p.vel.lenXZ() + 1); // a bit faster than they slide, or they'd catch up with it and it would seem stuck to them
        b.vel.set(f.x * away, 0.8, f.z * away);
        this.touch(p); b.slow = 4; // and it stops a few metres on
        p.noTouch = Math.max(p.noTouch, 0.3);
        if (o && o.team !== p.team) { o.stun = 0.7 * o.getUp; o.noTouch = 0.6; }
        this.tackled(p, o, true);
        // Got the ball, but hurt them doing it: that is a foul too.
        const hurt = o && o.team !== p.team && injure(this, o, impact(p, o, true) - 0.35);
        if (hurt) { this.foul(p, o, { slide: true, hadBall: true, hurt }); return; }
      }
      if (p.ai.slideTouched || p.ai.slideFouled) continue;
      for (const q of this.opponents(p.team)) {
        if (off(q.pos) < 0.42 && q.stun <= 0) {
          p.ai.slideFouled = true;
          q.stun = 1.1 * q.getUp;
          this.emit('slid', { player: p, from: q, by: this.people.includes(p), off: this.people.includes(q) });
          this.foul(p, q, { slide: true, hadBall: b.owner === q });
          return;
        }
      }
    }
  }

  foul(by, on, how) { foul(this, by, on, how); }

  // ------------------------------------------------------------ goalkeeping
  /**
   * A keeper goes for the ball at someone's feet, with the hands. No dice: a good
   * keeper has it, unless you cut away or do a skill move at that very moment.
   */
  smother(gk) {
    const b = this.ball, o = b.owner, d = gk.pos.distXZ(b.pos);
    if (this.state !== 'play' || !o || o.team === gk.team || o.holding || d > 1.5 || b.pos.y > 1 || !this.inOwnBox(gk)) return false;
    gk.tackleCd = 0.9;
    const skips = (this.time - (o.cutAt ?? -9) < 0.45 ? 0.3 : 0) + (o.skill !== 0 ? 0.3 : 0) + (o.input.closeControl ? 0.08 : 0);
    if (0.75 + 0.6 * (gk.attrs.keeper - onBall(o)) - skips - Math.max(0, d - 0.9) * 0.3 < 0.55) return false; // round them
    this.touch(gk); this.passTarget = null;
    b.owner = gk; gk.holding = true; gk.ai.hold = 0;
    o.stun = Math.max(o.stun, 0.25); o.noTouch = 0.6;
    this.emit('save', { player: gk, caught: true });
    return true;
  }
  keeperSaves() {
    const b = this.ball;
    if (b.owner) return;
    const spd = b.vel.len();
    for (const t of this.teams) {
      const gk = t.players[0];
      // Down on the grass with the ball rolling next to them: they pull it in.
      if (spd < 4 && b.pos.y < 0.6 && gk.stretch(tmpA, tmpB) && gk.dive < DIVE_TIME - 0.3 && this.inOwnBox(gk) && this.state === 'play' && !(gk.noTouch > 0)
        && !(this.lastKick.player?.team === gk.team && this.time - this.lastKick.time < 2) && nearest(b.pos, tmpA, tmpB, tmpC) > 0.4 && tmpC.dist(b.pos) < 0.85) {
        this.touch(gk); b.owner = gk; gk.holding = true; gk.ai.hold = 0;
        this.emit('save', { player: gk, caught: true });
        return;
      }
      if (gk.stun > 0 || (gk.ai.saveCd && this.time < gk.ai.saveCd)) continue;
      if (!this.inOwnBox(gk)) continue;
      if (this.lastKick.player && this.lastKick.player.team === gk.team && this.time - this.lastKick.time < 2) continue;
      // The ball has to meet the body: stretched out in a dive, or upright with the arms out.
      const cz = gk.pos.z, diving = !!gk.stretch(tmpA, tmpB);
      let dh, touching, low = false; // low: at the legs, which stop it but don't catch it
      if (diving) {
        low = nearest(b.pos, tmpA, tmpB, tmpC) < 0.4;
        dh = tmpC.sub(b.pos).len(); touching = dh < 0.42 + 0.14 * gk.attrs.keeper;
      } else {
        dh = Math.hypot(b.pos.x - gk.pos.x, b.pos.z - cz);
        touching = b.pos.y < 2.45 + gk.pos.y && dh < (b.pos.y > 0.7 + gk.pos.y ? 0.85 : 0.6);
      }
      if (touching && spd > 3) {
        gk.ai.saveCd = this.time + 0.5;
        const skill = gk.attrs.keeper; // from close by there is hardly time to react: the best need the least of it
        const late = this.cage || !this.lastKick.shot ? 0 : clamp(0.95 - (this.time - this.lastKick.time), 0, 0.6) * 0.32 * clamp(1.85 - 1.6 * skill, 0.3, 1) + (dh > 0.35 ? 0.03 : 0);
        const pSave = (this.cage ? 0.8 : 1) * clamp(skill * 1.12 - Math.max(0, spd - 18) * 0.011 + (dh < 0.35 ? 0.15 : 0) + 0.1, 0.15, 0.98) - late;
        // No dice: what gets through the gloves is hit hard, from close, or just within their reach.
        if (gk.isHuman || pSave >= (this.cage ? 0.64 : 0.8)) { // yours keep what they get a glove to
          this.touch(gk);
          const catchable = !low && spd < 10 + 11 * skill;
          if (catchable) {
            b.owner = gk; gk.holding = true; gk.ai.hold = 0;
            this.emit('save', { player: gk, caught: true });
          } else {
            // Push it wide, away from anyone waiting for a rebound, or round the post if it is close.
            const gx = this.goalX(gk.team), out = Math.sign(-gx), side = Math.sign(diving ? tmpB.z - tmpA.z : b.pos.z - cz) || 1;
            const vz = 1.8 + spd * 0.125, toPost = GOAL_W / 2 + 0.8 - b.pos.z * side, gap = Math.abs(b.pos.x - gx);
            const round = !this.cage && spd > 14 && toPost < 2.2 && gap > 0.3 && skill > 0.7;
            b.vel.set(round ? (-out * gap) / Math.max(0.1, (toPost / vz) * 1.8) : out * (1 + spd * 0.06), 1.7, side * vz);
            b.spin.set(0, 0, 0);
            this.emit('save', { player: gk, caught: false });
          }
          this.countOnTarget(1 - gk.team);
        } else { // through the gloves, with some of the sting taken out
          this.touch(gk);
          b.vel.scale(0.68); b.vel.z += (Math.sign(b.pos.z - cz) || 1) * 1.2; b.vel.y += 0.7;
          this.emit('deflect', { player: gk });
        }
      }
    }
  }

  /** The ball against a keeper's legs, where they really are: this always stops it, whatever the gloves did. */
  legSave(gk) {
    const legs = gk.legs(LIMBS), b = this.ball, min = LEG + BALL_R;
    if (!legs) return false;
    let d = min;
    for (const [hip, knee, foot] of legs) for (const [from, to] of [[hip, knee], [knee, foot]]) {
      nearest(b.pos, from, to, tmpC);
      const l = tmpC.dist(b.pos);
      if (l < d) { d = l; tmpD.copy(b.pos).sub(tmpC); }
    }
    if (d >= min || d < 1e-4) return true;
    tmpD.scale(1 / d);
    const vn = (b.vel.x - gk.vel.x) * tmpD.x + b.vel.y * tmpD.y + (b.vel.z - gk.vel.z) * tmpD.z;
    b.pos.addScaled(tmpD, min - d); b.pos.y = Math.max(b.pos.y, BALL_R);
    if (vn >= 0) return true;
    b.vel.addScaled(tmpD, -1.4 * vn); b.vel.scale(0.75);
    gk.ai.saveCd = this.time + 0.3;
    this.blocked(gk, vn, true);
    return true;
  }
  /** It came back off a keeper: a save, if it was a shot. */
  blocked(gk, vn, legs) {
    const k = this.lastKick, shot = k.kind === 'shot' && k.player && k.player.team !== gk.team && this.time - k.time < 3 && vn < -5;
    this.touch(gk);
    if (shot) this.countOnTarget(1 - gk.team);
    this.emit(shot ? 'save' : 'deflect', { player: gk, caught: false, legs });
  }

  // Ball bouncing off bodies (chests, backs, legs) when not collected.
  bodyDeflections() {
    const b = this.ball;
    if (b.owner) return;
    for (const p of this.players) {
      if (b.lastTouch === p && p.noTouch > 0) continue;
      if (b.owner === p) continue; // the dribbler's feet are handled by touches
      const legs = p.role === ROLE.GK && this.legSave(p);
      if (this.flick?.p === p) continue; // it goes up past them
      if (p.lying(tmpA, tmpB)) {
        nearest(b.pos, tmpA, tmpB, tmpC);
        const d = tmpC.sub(b.pos).scale(-1).len();
        const min = BALL_R + 0.16;
        if (d > min || d < 1e-4) continue;
        tmpC.scale(1 / d);
        const vn = b.vel.dot(tmpC);
        b.pos.addScaled(tmpC, min - d); b.pos.y = Math.max(b.pos.y, BALL_R);
        if (vn < 0) { b.vel.addScaled(tmpC, -1.3 * vn); if (p.role === ROLE.GK) this.blocked(p, vn, false); else { this.touch(p); this.emit('deflect', { player: p }); } }
        continue;
      }
      const y = b.pos.y - p.pos.y;
      if (y > 1.78 + BALL_R * 0.8 || (legs && y < 0.77)) continue; // over the head, or down where the keeper's legs have had their say
      // Upright: how wide (each way, to the sides) and how thick the body is at that height.
      const [wide, thick] = y < 0.85 ? LEGS : y < 1.5 ? CHEST : HEAD;
      const c = Math.cos(p.yaw), s = Math.sin(p.yaw), min = thick + BALL_R;
      const side = clamp((b.pos.z - p.pos.z) * c - (b.pos.x - p.pos.x) * s, -wide, wide), cx = p.pos.x - s * side, cz = p.pos.z + c * side;
      const dx = b.pos.x - cx, dz = b.pos.z - cz;
      const d = Math.hypot(dx, dz);
      if (d < min && d > 1e-4) {
        const nx = dx / d, nz = dz / d;
        b.pos.x = cx + nx * min; b.pos.z = cz + nz * min;
        if (this.cage) b.collideCage(); // squeezed against the fence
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
      if (this.cage) return; // the walls bring it back
      this.emit('whistle', {});
      if (lastTeam === def) {
        this.award('corner', 1 - def, new V3(s * (HALF_L - 0.3), 0, Math.sign(p.z || 1) * (HALF_W - 0.3)));
      } else {
        const k = this.lastKick, wide = Math.max(0, Math.abs(p.z) - GOAL_W / 2), high = Math.max(0, p.y - GOAL_H);
        if (k.shot && k.player.team !== def && this.time - k.time < 4) this.emit('miss', { player: k.player, by: Math.hypot(wide, high), over: high > wide });
        this.award('goalkick', def, new V3(s * (HALF_L - 5.5), 0, Math.sign(p.z || 1) * 5));
      }
      return;
    }
    if (!this.cage && Math.abs(p.z) > HALF_W + BALL_R) {
      this.emit('whistle', {});
      this.beginRestart('throw', 1 - lastTeam, new V3(clamp(p.x, -HALF_L + 1, HALF_L - 1), 0, Math.sign(p.z) * (HALF_W - 0.2)));
    }
  }

  /** The last kick was a shot by this team and went in or had to be saved: counts once. */
  countOnTarget(teamId) {
    const k = this.lastKick;
    if (!k.shot || k.player.team !== teamId) return;
    k.shot = false;
    if (!this.shootout) this.stats[teamId].onTarget++;
  }

  scoreGoal(teamId) {
    const t = this.teams[teamId];
    t.score++;
    this.state = 'goal';
    this.stateTime = 0;
    // An own goal is one that a defender kicked in, or had at their feet. In off
    // them, or poked away from an attacker, it is the goal of that attacker.
    const last = this.ball.lastTouch, mine = this.touched[teamId];
    const scorer = last?.team === teamId ? last : mine && mine.time > (this.played[1 - teamId] ?? -99) ? mine.player : null;
    this.countOnTarget(teamId);
    this.kickoffTeam = 1 - teamId;
    const f = this.fedBy, assist = scorer && f && f.player !== scorer && f.player.team === teamId && this.time - f.time < 10 ? f.name : null;
    this.goals.push({ team: teamId, index: scorer ? scorer.squad : null, minute: this.minute, when: this.minuteText, name: (scorer || last)?.name ?? null, assist });
    if (scorer) scorer.goals++;
    celebrate(this, teamId, scorer);
    this.goalCheck = goalReview(this, teamId, scorer);
    this.emit('goal', { team: teamId, scorer, own: !scorer, by: scorer || last });
  }

  // ----------------------------------------------------------- human helpers
  /**
   * How long (s) until `p` could be on the ball, lower is better. Counts the
   * run they are already on and where the ball is going, and marks down
   * players who are the wrong side of it when we are defending.
   */
  switchCost(p) {
    const b = this.ball, o = b.owner;
    if (o === p) return -2;
    if (!o && this.passTarget === p) return -1;
    const x = p.pos.x + p.vel.x * 0.3, z = p.pos.z + p.vel.z * 0.3;
    let cost = null, d = 0;
    for (let t = 0; t <= 3 && cost === null; t += 0.15) {
      if (o) tmpA.copy(b.pos).addScaled(o.vel, Math.min(t, 1.5));
      else this.predictBall(t, tmpA);
      d = Math.hypot(tmpA.x - x, tmpA.z - z);
      if (d / 7 <= t + 0.15) cost = d / 7;
    }
    if (cost === null) cost = 3 + d / 7;
    if (this.lastOwnerTeam !== p.team) {
      const beaten = (p.pos.x - b.pos.x) * this.teams[p.team].attackDir;
      if (beaten > 0) cost += Math.min(1.2, beaten / (6 * SCALE));
    }
    return cost + p.stun + (p.slide > 0 ? 1 : 0);
  }

  bestSwitch(skip, team) {
    let best = null, bc = Infinity;
    for (const p of this.teams[team].players) {
      if (p.role === ROLE.GK || skip.includes(p) || this.people.includes(p)) continue;
      const c = this.switchCost(p);
      if (c < bc) { bc = c; best = p; }
    }
    return best;
  }

  // Smart switching: you are always the outfield player closest to the ball.
  // A teammate who gets the ball is you at once. So is the one a pass is on its
  // way to, once it is nearer to them than to you. With the ball loose the lead has
  // to be clear for a moment, so control does not flicker between two side by side.
  autoSwitch(seat = this) {
    const h = seat.human, b = this.ball, o = b.owner, taken = this.friend ? this.people : [h];
    if (!h || seat.back || seat.opts.playerLock || !seat.opts.autoSwitch || this.state !== 'play' || (this.flick?.p === h && this.overhead(h))) return;
    if (o && !taken.includes(o) && o.team === h.team && o.role !== ROLE.GK) {
      // Two of you on one team: it goes to whoever is nearer.
      if (this.friend && this.people.some((q) => q !== h && q.team === h.team && q.pos.distXZ(o.pos) < h.pos.distXZ(o.pos))) return;
      // Unless you just picked someone else while they already had it.
      if (o !== seat.pickedOver || this.time - seat.pickedAt > 1.5) this.autoTo(o, seat);
      return;
    }
    if (o === h || h.slide > 0 || this.goingIn(h.team) || (o && o.team === h.team)) { seat.nearer = null; return; }
    const mine = h.pos.distXZ(b.pos), k = this.lastKick, to = !o && this.passTarget;
    let best = null;
    // Your side's pass is on its way: one switch, to who it is for, and there you stay until somebody has the ball.
    const ours = !o && k.player?.team === h.team && b.lastTouch === k.player && this.time - k.time < 4;
    if (ours && (h === to || (to && to.role === ROLE.GK) || (h !== k.player && (seat.lastSwitch ?? -9) >= k.time && (!to || this.time - seat.lastSwitch < 1.2)))) { seat.nearer = null; return; }
    // Pressing, your team-mates are right there with you: only for a clear lead, or you would be somebody else every second.
    let bd = mine - (o && h.input.pressing ? 2.5 : 1);
    for (const p of to && to.team === h.team && to.role !== ROLE.GK ? [to] : this.teams[h.team].players) {
      if (taken.includes(p) || p.role === ROLE.GK || p.slide > 0 || p.stun > 0.3 || (ours && p === k.player)) continue;
      const d = p.pos.distXZ(b.pos);
      // Straight back to the last one only for a clear reason.
      if (d < (p === seat.leftPlayer && this.time - seat.lastSwitch < 1 ? Math.min(bd, mine - 2.5) : bd)) { bd = d; best = p; }
    }
    // A loose ball a teammate is running for and will get to before you: you are them on the way there, not at the touch.
    if (!o && !best) {
      const eager = h.vel.x * (b.pos.x - h.pos.x) + h.vel.z * (b.pos.z - h.pos.z) > 0 ? 0 : 0.3, yours = interceptPoint(this, h, tmpA) + eager;
      for (const p of ours && to ? [to] : [this.passTarget, this.teams[h.team].chaser]) {
        if (!p || (ours && p === k.player) || p.team !== h.team || taken.includes(p) || p.role === ROLE.GK || p.slide > 0 || p.stun > 0.3 || (p === seat.leftPlayer && this.time - seat.lastSwitch < 1)) continue;
        const t = interceptPoint(this, p, tmpA);
        if (t < Math.min(0.75, yours - 0.1)) { best = p; break; }
      }
    }
    if (best !== seat.nearer) { seat.nearer = best; seat.nearerFrom = this.time; }
    // A player you picked by hand stays yours for a moment.
    if (!best || this.time - seat.nearerFrom < 0.03 || this.time - (seat.lastSwitch ?? -9) < 0.25 || this.time - (seat.pickedAt ?? -9) < 1.5) return;
    this.autoTo(best, seat);
  }

  autoTo(p, seat) {
    seat.leftPlayer = seat.human;
    this.setHuman(p, seat);
    seat.lastSwitch = this.time;
  }

  /**
   * Switch by hand: to `pick` if given, else whoever is best placed. Pressing
   * again quickly moves on to the next best instead of bouncing back.
   */
  switchToBest(pick = null, seat = this) {
    const h = seat.human;
    if (!h || seat.opts.playerLock) return;
    if (!seat.switchSeen || this.time - (seat.lastSwitch ?? -9) > 1.5) seat.switchSeen = [];
    seat.switchSeen.push(h);
    let best = pick || this.bestSwitch(seat.switchSeen, h.team);
    if (!best) { seat.switchSeen = [h]; best = this.bestSwitch(seat.switchSeen, h.team); }
    if (!best) return;
    seat.pickedAt = this.time; seat.pickedOver = this.ball.owner;
    this.setHuman(best, seat); seat.lastSwitch = this.time;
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

  /** How you switch players, changed in the middle of the match. */
  setSwitching(opts, seat = this) {
    Object.assign(seat.opts, opts);
    if (seat.opts.playerLock) this.setHuman(this.atPosition(seat.opts.position, seat.opts.spot, seat.human.team), seat);
  }

  jump(p) { p.jump(); }

  // Change a team's game plan (pre-match or on the fly).
  /** The keeper with the ball in hand, if there is one. */
  get keeperWithBall() { const o = this.ball.owner; return o?.role === ROLE.GK && o.holding === true ? o : null; }
  /** Which way someone near the keeper leaves (a unit vector, into `out`): straight away from them, but never back towards the goal. */
  wayOut(gk, q, out) {
    const up = -Math.sign(this.goalX(gk.team)), z = q.pos.z - gk.pos.z, x = Math.max(0.3 * Math.abs(z), (q.pos.x - gk.pos.x) * up, 0.05), l = Math.hypot(x, z);
    return out.set((x / l) * up, 0, z / l);
  }
  /** A keeper with the ball in hand gets the room of a free kick: the others walk off (see sim/ai.js), you are walked off, and nobody comes closer. */
  giveRoom(gk) {
    if (gk !== this.keeperWithBall) return;
    for (const q of this.opponents(gk.team)) {
      const d = q.pos.distXZ(gk.pos);
      if (d >= FK_DIST) continue;
      const way = this.wayOut(gk, q, tmpA), was = Math.min(FK_DIST, q.from.distXZ(gk.pos)), on = q.vel.x * way.x + q.vel.z * way.z, least = q.isHuman ? 4 : 0;
      if (d < was) q.pos.addScaled(way, was - d);
      if (on < least) q.vel.addScaled(way, least - on);
      q.pos.x = clamp(q.pos.x, -RUN_X, RUN_X); q.pos.z = clamp(q.pos.z, -RUN_Z, RUN_Z);
    }
  }
  setTactics(teamId, patch) {
    const t = this.teams[teamId];
    const before = t.tactics.formation;
    Object.assign(t.tactics, patch);
    if (t.tactics.formation !== before || 'shape' in patch || 'cageShape' in patch) { if (t.tactics.formation !== before) this.arrange(t); applyFormation(t); }
    armband(this, t);
    // Someone else is to take the one that is waiting: they change places.
    const r = this.state === 'restart' && 'takers' in patch && this.restart?.team === teamId ? this.restart : null, now = r && this.namedTaker(r.type, teamId, r.at);
    if (now && now !== r.taker) { r.taker.pos.copy(now.pos); r.taker.holding = false; this.beginRestart(r.type, teamId, r.at, now); }
    if (patch.mentality !== undefined) this.emit('tactics', { team: teamId, text: MENTALITY.find((m) => m.key === t.tactics.mentality).label });
    else this.emit('tactics', { team: teamId, text: 'Tactics updated' });
  }

  /** Another formation: everybody to the place that suits them. Before the match someone from the bench may start instead. */
  arrange(t) {
    if (this.cage || this.opts.practice) return;
    const free = this.half === 1 && this.clock === 0;
    rearrange(t, { stars: t.id === this.opts.humanTeam ? this.opts.stars || [] : [], swap: free ? (p, q) => this.swapPlayers(t.id, p, q) : null });
  }
  /** Bring someone on, or swap two positions; see squad.js. */
  swapPlayers(teamId, a, b) { return swapPlayers(this, teamId, a, b); }

  requestPass(p) {
    this.passRequest = { player: p, time: this.time };
    this.emit('call', { player: p });
  }

  get minute() {
    const m = Math.floor((this.clock / this.opts.halfSeconds) * 45) + (this.half === 2 ? 45 : 0);
    return Math.min(m, this.half === 2 ? 90 : 45);
  }
  /** As on the scoreboard: 45+2' in added time. */
  get minuteText() {
    const over = this.added === null ? 0 : Math.floor((this.clock / this.opts.halfSeconds - 1) * 45) + 1;
    return `${this.minute}${over > 0 ? `+${over}` : ''}'`;
  }

  /** The running clock: 12:34, and 45:00 +1:20 in added time. */
  get clockText() {
    if (this.shootout) return 'Penalties';
    const s = Math.floor((this.clock / this.opts.halfSeconds) * 2700), start = this.half === 2 ? 2700 : 0;
    const show = (t) => `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
    return show(start + Math.min(s, 2700)) + (this.added === null || s < 2700 ? '' : ` +${show(s - 2700).replace(/^0/, '')}`);
  }

  drainEvents() { const e = this.events; this.events = []; return e; }
}
