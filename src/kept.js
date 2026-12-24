// A match you leave is kept, and goes on where it was when you come back: the
// score, the clock, where everybody stood, cards, injuries and who is off. One for
// each career, league and cup, and one for single matches. Leaving is no way out
// of a red card or a defeat; giving the match up is (forfeit in main.js).
import { CLUBS } from './sim/teams.js';
import { V3, clamp, makeRng } from './sim/vec.js';
import { cleanPlan } from './net/wire.js';
import { NAMED } from './sim/tactics.js';
import { armband } from './sim/squad.js';
import { startShootout, keepShootout } from './sim/shootout.js';
import { crest } from './crest.js';

const KEY = 'fg19.matches.v1';
const WHO = ['name', 'number', 'squad', 'natural', 'attrs', 'stamina', 'fit', 'yellow', 'warned', 'goals', 'hurt', 'hurtFor', 'halved'];
const flat = (v) => [v.x, v.y, v.z].map((n) => Math.round(n * 1000) / 1000);

/** Can this one be left and picked up again as it is? A goal or a VAR check is settled first: see settle. */
export const plain = (m) => ['play', 'restart', 'dead', 'halftime'].includes(m.state);

/** What is being looked at is decided now, as it would have been in a moment. */
function settle(m) {
  if (m.goalCheck) { const check = m.goalCheck; m.goalCheck = null; check(); }
  if (m.state === 'var' && m.review) { const { finish } = m.review; m.review = null; finish(); }
  m.events = m.events.filter((e) => e.type !== 'var'); // no check to be shown any more
}
/** The match as plain data, or null if there is nothing left to play. */
export function pack(m) {
  if (!plain(m)) settle(m);
  if (m.state === 'fulltime') return null;
  const at = (p) => (p && m.players.includes(p) ? [p.team, m.teams[p.team].players.indexOf(p)] : null), who = (p) => Object.fromEntries(WHO.map((k) => [k, p[k]])), { ball: b, restart: r } = m;
  return {
    state: m.state === 'dead' ? 'restart' : m.state, restart: r && { type: r.type, team: r.team, at: flat(r.at) },
    ...Object.fromEntries(['time', 'clock', 'half', 'lost', 'added', 'takenAt', 'kickoffTeam', 'lastOwnerTeam', 'goals', 'cards', 'stats'].map((k) => [k, m[k]])), shootout: m.shootout ? keepShootout(m) : null,
    human: at(m.back || m.human), ball: { pos: flat(b.pos), vel: flat(b.vel), spin: flat(b.spin), owner: at(b.owner), last: at(b.lastTouch), held: b.owner?.holding === true },
    teams: m.teams.map((t) => ({ score: t.score, attackDir: t.attackDir, subs: t.subs, captain: t.captain, tactics: t.tactics, bench: t.bench.map(who), off: t.off.map((p) => ({ ...who(p), red: p.red })),
      players: t.players.map((p) => ({ ...who(p), index: p.index, role: p.role, home: [p.home.x, p.home.z], pos: flat(p.pos), vel: flat(p.vel), yaw: p.yaw, winded: p.winded })) })),
  };
}
/** Put a new match, made with the same options, where `d` (from pack, read by clean) left off. */
export function unpack(m, d) {
  m.teams.forEach((t, k) => {
    const from = d.teams[k];
    while (t.players.length > from.players.length) m.players.splice(m.players.indexOf(t.players.pop()), 1); // sent off
    from.players.forEach(({ home: [x, z], pos, vel, ...rest }, i) => {
      const p = t.players[i];
      if (!p) return;
      Object.assign(p, rest, { home: { x, z }, holding: false });
      p.pos.set(pos[0], 0, pos[2]); p.vel.set(vel[0], 0, vel[2]);
      p.stun = p.trip = p.slide = p.dive = p.jumpV = p.celebrate = p.kickAnim = 0;
    });
    Object.assign(t, { score: from.score, attackDir: from.attackDir, subs: from.subs, bench: from.bench, off: from.off, captain: from.captain });
    Object.assign(t.tactics, from.tactics);
  });
  for (const k of ['time', 'clock', 'half', 'added', 'takenAt', 'goals', 'cards', 'stats', 'kickoffTeam', 'lastOwnerTeam']) m[k] = d[k];
  for (const t of m.teams) armband(m, t);
  m.rng = makeRng(((m.opts.seed + Math.round(d.time * 120) * 7919) >>> 0) || 1);
  const at = (v) => (v && m.teams[v[0]].players[v[1]]) || null, b = m.ball, r = d.restart;
  m.setHuman(m.opts.playerLock ? m.atPosition(m.opts.position, m.opts.spot) : (d.human?.[1] && at(d.human)) || m.striker(m.teams[0]));
  m.events = [];
  if (d.shootout || (d.golden && m.level())) startShootout(m, d.shootout || {}); // golden: kept when the next goal still won
  else if (d.state === 'halftime') { m.state = 'halftime'; m.stateTime = 0; m.restart = null; }
  else if (d.state === 'goal' || (r && r.type === 'kickoff')) m.setupKickoff(r ? r.team : d.kickoffTeam);
  else if (r) m.award(r.type, r.team, new V3(...r.at));
  else {
    m.state = 'play'; m.stateTime = 1; m.restart = null;
    b.reset(d.ball.pos[0], d.ball.pos[2]);
    b.pos.set(...d.ball.pos); b.prev.copy(b.pos); b.vel.set(...d.ball.vel); b.spin.set(...d.ball.spin);
    b.owner = at(d.ball.owner); b.lastTouch = at(d.ball.last);
    if (b.owner && d.ball.held && b.owner.role === 'GK') { b.owner.holding = true; b.owner.ai.hold = 0; }
  }
  m.lost = d.lost;
}

// ------------------------------------------------- read from the browser
const num = (v, lo, hi, or = 0) => (Number.isFinite(v) ? clamp(v, lo, hi) : or), int = (v, lo, hi, or) => Math.round(num(v, lo, hi, or)), one = (v, list) => (list.includes(v) ? v : list[0]);
const text = (v, n = 30) => String(v ?? '').replace(/[<>&"`]/g, '').slice(0, n), list = (v, n) => (Array.isArray(v) ? v.slice(0, n) : []), xyz = (v, far = 60) => [0, 1, 2].map((i) => num(v?.[i], -far, far)), place = (v) => (Array.isArray(v) && [0, 1].includes(v[0]) && Number.isInteger(v[1]) ? [v[0], v[1]] : null);
const SPOTS = ['GK', 'RB', 'CB', 'LB', 'CDM', 'CM', 'CAM', 'RM', 'LM', 'RW', 'LW', 'ST'];
function person(p) {
  const attrs = Object.fromEntries(Object.entries(p?.attrs || {}).filter(([k, v]) => /^[a-z]{2,10}$/i.test(k) && Number.isFinite(v)).map(([k, v]) => [k, clamp(v, 0, 1)]));
  return { name: text(p.name) || 'Player', number: int(p.number, 1, 99, 1), squad: int(p.squad, 0, 1e9), natural: SPOTS.includes(p.natural) ? p.natural : undefined, attrs, stamina: num(p.stamina, 0, 5, 1), fit: num(p.fit, 0.3, 1, 1), yellow: int(p.yellow, 0, 1), warned: p.warned === true, goals: int(p.goals, 0, 99), hurt: one(p.hurt, [null, 'knock', 'injury']), hurtFor: num(p.hurtFor, 0, 1e4), halved: p.halved === true };
}
/** Field by field, so that a broken or older copy can't break the game. Null if it isn't a whole match. */
function clean(d) {
  if (!d || !Array.isArray(d.teams) || d.teams.length !== 2 || !d.teams.every((t) => Array.isArray(t?.players) && t.players.length >= 5 && t.players.length <= 11)) return null;
  const r = d.restart, side = (v, or = 0) => one(v, [or, 1 - or]);
  return {
    state: one(d.state, ['play', 'restart', 'goal', 'halftime']), restart: r && d.state === 'restart' ? { type: one(r.type, ['freekick', 'penalty', 'corner', 'goalkick', 'throw', 'kickoff']), team: side(r.team), at: xyz(r.at) } : null,
    time: num(d.time, 0, 1e5), clock: num(d.clock, 0, 1e4), half: side(d.half - 1) + 1, lost: num(d.lost, 0, 20), added: d.added === null ? null : int(d.added, 1, 7, 1), takenAt: num(d.takenAt, -99, 1e5, -99), golden: d.golden === true, shootout: Array.isArray(d.shootout?.kicks) ? { kicks: [0, 1].map((i) => list(d.shootout.kicks[i], 60).map((k) => k === true)), first: side(d.shootout.first) } : null, kickoffTeam: side(d.kickoffTeam), lastOwnerTeam: side(d.lastOwnerTeam),
    goals: list(d.goals, 99).map((g) => ({ team: side(g?.team), index: Number.isInteger(g?.index) ? g.index : null, minute: int(g?.minute, 0, 90), when: text(g?.when, 8), name: g?.name ? text(g.name) : null, assist: g?.assist ? text(g.assist) : null })),
    cards: list(d.cards, 40).map((c) => ({ team: side(c?.team), color: one(c?.color, ['yellow', 'red']), name: text(c?.name), minute: int(c?.minute, 0, 90), when: text(c?.when, 8) })),
    stats: [0, 1].map((i) => Object.fromEntries(['shots', 'onTarget', 'passes', 'possession', 'fouls'].map((k) => [k, num(d.stats?.[i]?.[k], 0, 1e5)]))),
    human: place(d.human), ball: { pos: xyz(d.ball?.pos), vel: xyz(d.ball?.vel), spin: xyz(d.ball?.spin, 400), owner: place(d.ball?.owner), last: place(d.ball?.last), held: d.ball?.held === true },
    teams: d.teams.map((t, k) => ({ score: int(t.score, 0, 99), attackDir: t.attackDir === -1 ? -1 : 1, subs: int(t.subs, 0, 5), captain: Number.isInteger(t.captain) ? t.captain : null, bench: list(t.bench, 12).map(person), off: list(t.off, 20).map((p) => ({ ...person(p), ...([true, 'banned'].includes(p?.red) && { red: p.red }) })),
      tactics: { ...cleanPlan(t.tactics), takers: Object.fromEntries(Object.entries(t.tactics?.takers || {}).filter(([q, v]) => NAMED.includes(q) && Number.isInteger(v))) },
      players: t.players.map((p, i) => ({ ...person(p), index: int(p.index, 0, 10, i), role: one(p.role, i ? ['MID', 'GK', 'DEF', 'FWD'] : ['GK', 'MID', 'DEF', 'FWD']), home: [num(p.home?.[0], -60, 60), num(p.home?.[1], -40, 40)], pos: xyz(p.pos), vel: xyz(p.vel, 12), yaw: num(p.yaw, -1e3, 1e3, k ? Math.PI : 0), winded: p.winded === true })) })),
  };
}
const LEVELS = ['pro', 'amateur', 'normal', 'world'], places = (v) => list(v, 20).filter(Number.isInteger);
function cleanOpts(o) {
  return { halfSeconds: num(o?.halfSeconds, 30, 900, 240), difficulty: one(o?.difficulty, LEVELS), keeper: one(o?.keeper, LEVELS), first: one(o?.first, [0, 1]), golden: o?.golden === true, before: Array.isArray(o?.before) ? [0, 1].map((i) => int(o.before[i], 0, 99, 0)) : null, var: o?.var !== false, injuries: o?.injuries !== false, stars: places(o?.stars), out: places(o?.out), banned: places(o?.banned), seed: int(o?.seed, 0, 1e10, 1) };
}

/** The matches you left, by slot: 'career1', 'league0', 'cup-full', 'match'... */
export class Kept {
  constructor() {
    this.all = {};
    try {
      for (const [slot, k] of Object.entries(JSON.parse(localStorage.getItem(KEY)) || {})) {
        const match = clean(k?.match), clubs = list(k?.clubs, 2);
        if (!/^[a-z]+[-a-z0-9]*$/.test(slot) || !match || clubs.length !== 2 || !clubs.every((c) => CLUBS[c])) continue;
        this.all[slot] = { match, clubs, opts: cleanOpts(k.opts), flip: k.flip === true, stamp: text(k.stamp, 60), at: num(k.at, 0, 1e15), minute: text(k.minute, 8), picked: k.picked && { mode: one(k.picked.mode, ['match', 'cage']), venue: one(k.picked.venue, ['home', 'away']) } };
      }
    } catch { this.all = {}; /* none, or broken */ }
  }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.all)); } catch { /* no room: it lasts until you close the page */ } }
  put(slot, k) { this.all[slot] = k; this.save(); }
  drop(slot) { if (this.all[slot]) { delete this.all[slot]; this.save(); } }
}
/** MCI 1 - 0 LIV, 37', home side first. */
export function keptLine({ clubs, flip, match: { teams, state, shootout }, minute }) {
  const [a, b] = flip ? [1, 0] : [0, 1];
  return `${CLUBS[clubs[a]].short} ${teams[a].score} - ${teams[b].score} ${CLUBS[clubs[b]].short}, ${shootout ? 'penalties' : state === 'halftime' ? 'half time' : minute}`;
}
/** The box in place of the Play button: go on with it, or give it up. */
export const keptBox = (slot, k, note = '') => `<div class="kept"><p>${crest(k.clubs[k.flip ? 1 : 0])}<b>${keptLine(k)}</b>${crest(k.clubs[k.flip ? 0 : 1])}</p>${note && `<p class="note">${note}</p>`}<button class="primary" data-kept="${slot}">Carry on with the match</button><button class="secondary" data-forfeit="${slot}">Forfeit</button></div>`;
