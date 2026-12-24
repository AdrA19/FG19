// Penalty shoot-out: how a cup match that is still level at the end is settled.
// Five kicks each, by turns and all at the same goal, then one each until one
// side is ahead. The match keeps it in `m.shootout`:
// { kicks: [[true, false...], [...]] by team, first: who began, end: 1 or -1, the goal they shoot at,
//   turn: whose kick it is, over: when that one was decided, or null }.
import { V3, clamp } from './vec.js';
import { HALF_L, GOAL_W, GOAL_H, PEN_SPOT, BALL_R } from './constants.js';
import { ROLE } from './player.js';
import { thinkTeam, standBy } from './ai.js';
import { celebrate } from './celebrate.js';

export const EACH = 5;
const WALK = 2.6; // seconds from one kick to the next one: the ball is put down again (as SETTLE.penalty)
const SEE = 1.4; // and to look at how the last one went

export const scored = (kicks) => kicks.map((k) => k.filter(Boolean).length);
/** Can the other side not catch up anymore? */
export function decided(kicks) {
  const [a, b] = scored(kicks), [x, y] = kicks.map((k) => k.length);
  return x < EACH || y < EACH ? a > b + EACH - y || b > a + EACH - x : x === y && a !== b;
}
/** One nobody plays: [home, away]. gap: how much better the home side is. */
export function shootOut(rng, gap = 0) {
  const kicks = [[], []], first = rng() < 0.5 ? 0 : 1;
  for (let i = first; !decided(kicks); i++) kicks[i % 2].push(rng() < clamp(0.75 + (i % 2 ? -gap : gap) * 0.06, 0.55, 0.9));
  return scored(kicks);
}
/** Who goes through: more goals, or level and more penalties. goals: [home, away], with a first leg if there was one. */
export const through = (m, goals = [m.hg, m.ag]) => ((goals[0] - goals[1] || (m.pens?.[0] ?? 0) - (m.pens?.[1] ?? 0)) > 0 ? m.home : m.away);
export const isPens = (p) => Array.isArray(p) && p.length === 2 && p.every((n) => Number.isInteger(n) && n >= 0 && n < 100) && p[0] !== p[1];

/** Everybody but the keeper by turns, whoever is named for penalties first and then the best shots. */
function taker(m, team) {
  const { players, tactics } = m.teams[team], named = m.cage ? null : tactics.takers?.penalty, rank = (p) => (p.squad === named ? 9 : p.attrs.shot);
  const list = players.filter((p) => p.role !== ROLE.GK).sort((a, b) => rank(b) - rank(a));
  return list[m.shootout.kicks[team].length % list.length];
}

function next(m) {
  const s = m.shootout, n = s.kicks[0].length + s.kicks[1].length;
  m.handBack(true);
  s.turn = (n + s.first) % 2; s.over = null;
  for (const t of m.teams) t.attackDir = t.id === s.turn ? s.end : -s.end;
  m.state = 'dead'; m.stateTime = 0;
  m.ball.owner = m.passTarget = m.passRequest = null;
  for (const p of m.players) p.holding = false;
  m.restart = { type: 'penalty', team: s.turn, at: new V3(s.end * (HALF_L - PEN_SPOT), 0, 0), taker: taker(m, s.turn) };
}
/** Level at the end. kicks, first: to go on with one that was left. */
export function startShootout(m, { kicks = [[], []], first = m.opts.first } = {}) {
  m.shootout = { kicks, first, end: m.teams[0].attackDir, turn: first, over: null };
  m.goalCheck = m.review = m.flick = m.tight = m.missed = m.onside = null;
  m.offsideFlags.clear();
  if (decided(kicks)) { finish(m); return; }
  next(m);
  if (!kicks[0].length && !kicks[1].length) { m.emit('whistle', { long: true }); m.emit('toast', { text: 'PENALTY SHOOT-OUT' }); }
}
function finish(m, last = null) {
  const [a, b] = scored(m.shootout.kicks), winner = a > b ? 0 : 1;
  m.handBack(true);
  m.state = 'goal'; m.stateTime = 0; m.restart = null; // everybody celebrates, then it is over
  celebrate(m, winner, last?.team === winner ? last : m.teams[winner].players[0]);
}
function result(m, good) {
  const s = m.shootout, { player } = m.lastKick, { kicks, turn } = s;
  kicks[turn].push(good);
  s.over = m.time;
  m.emit('spot', { player, team: turn, good, saved: !good && m.ball.lastTouch?.role === ROLE.GK, won: decided(kicks) });
}

/** A kick at the goal on the `end` side, on its way: one step on. True or false once it is decided. */
export function stepKick(m, dt, end) {
  const b = m.ball;
  for (const p of m.players) if (p.role !== ROLE.GK) p.noTouch = 1; // one touch each: no rebounds
  m.controlBall(dt);
  b.step(dt);
  m.keeperSaves(dt);
  m.bodyDeflections();
  const { x, y, z } = b.pos, since = m.time - m.takenAt;
  if (x * end > HALF_L + BALL_R) return Math.abs(z) < GOAL_W / 2 && y < GOAL_H && Math.abs(b.prev.z) < GOAL_W / 2;
  if (b.owner || since > 5 || (since > 0.2 && b.vel.x * end < 0.3)) return false; // held, or not going there anymore
  return undefined;
}

/** One step of it, in place of the match's own. */
export function stepShootout(m, dt) {
  const s = m.shootout;
  if (m.state === 'goal') {
    m.stepPlayers(dt, true); m.rollOn(dt);
    if (m.stateTime > 3.6) m.blowUp();
    return;
  }
  if (s.over !== null) {
    m.stepPlayers(dt, true); m.rollOn(dt);
    if (m.time - s.over < SEE) return;
    if (decided(s.kicks)) finish(m, s.kicks[s.turn].at(-1) ? m.lastKick.player : null); else next(m);
    return;
  }
  for (const t of m.teams) if (m.state === 'play') standBy(m, t, dt); else thinkTeam(m, t, dt);
  m.stepPlayers(dt, false);
  if (m.state === 'dead') {
    m.rollOn(dt);
    const { team, at, taker: who } = m.restart;
    if (m.stateTime > WALK) m.beginRestart('penalty', team, at, who);
    return;
  }
  if (m.state === 'restart') { m.holdRestart(dt); return; }
  const good = stepKick(m, dt, s.end);
  if (good !== undefined) result(m, good);
}
/** For keeping a match that is left right now: a kick on its way counts as it was going to end. */
export function keepShootout(m) {
  const s = m.shootout, kicks = s.kicks.map((k) => [...k]);
  if (m.state === 'play' && s.over === null) kicks[s.turn].push(m.headedIn(s.turn));
  return { kicks, first: s.first };
}
