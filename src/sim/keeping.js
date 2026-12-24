// Goalkeeper practice: you stand in goal and the kicks keep coming, penalties,
// shots from further out or both. The match keeps it in `m.keeping`:
// { end: the goal they shoot at, 1 or -1, at: where this kick is taken, n: kicks so far, saved, goals,
//   run: saves in a row, over: when this kick was decided, or null }.
import { V3 } from './vec.js';
import { HALF_L, PEN_SPOT } from './constants.js';
import { ROLE } from './player.js';
import { thinkTeam, standBy } from './ai.js';
import { stepKick } from './shootout.js';

const SEE = 1.2; // seconds to look at how a kick went

export function startKeeping(m) {
  m.keeping = { end: m.teams[1].attackDir, at: null, n: 0, saved: 0, goals: 0, run: 0, over: null };
  m.setHuman(m.teams[0].players[0]);
  nextKick(m);
}

/** Everybody back in place, and somebody of theirs with a ball in front of your goal. */
export function nextKick(m) {
  const s = m.keeping, { rng } = m, gk = m.teams[0].players[0], kicks = m.opts.kicks || 'both';
  const theirs = m.teams[1].players.filter((p) => p.role !== ROLE.GK), taker = theirs[s.n % theirs.length];
  const far = kicks === 'shots' || (kicks === 'both' && s.n % 2 === 1); // both: by turns
  const d = PEN_SPOT * (far ? 1.15 + rng() * 0.75 : 1), a = far ? (rng() - 0.5) * 1.3 : 0;
  s.at = new V3(s.end * (HALF_L - Math.cos(a) * d), 0, Math.sin(a) * d);
  s.n++; s.over = null;
  for (const p of m.players) { p.stun = p.trip = p.jumpV = p.noTouch = 0; p.stamina = p.maxStamina; }
  m.state = 'dead'; // no word of a penalty each time
  m.drilling = true;
  m.beginRestart('penalty', 1, s.at, taker);
  m.drilling = false;
  Object.assign(m.restart, { wait: 1.5 + rng() * 1.5, ...(far && { power: 0.7 + rng() * 0.12, curl: rng() < 0.4 ? (rng() < 0.5 ? -0.6 : 0.6) : 0 }) });
  taker.yaw = Math.atan2(-s.at.z, s.end * HALF_L - s.at.x);
  taker.pos.set(s.at.x - Math.cos(taker.yaw) * 0.7, 0, s.at.z - Math.sin(taker.yaw) * 0.7);
  gk.yaw = Math.atan2(s.at.z - gk.pos.z, s.at.x - gk.pos.x);
  m.emit('reset', {});
}

/** One step of it, in place of the match's own. */
export function stepKeeping(m, dt) {
  const s = m.keeping;
  if (s.over !== null) {
    m.stepPlayers(dt, true); m.rollOn(dt);
    if (m.time - s.over > SEE) nextKick(m);
    return;
  }
  for (const t of m.teams) if (m.state === 'play') standBy(m, t, dt); else thinkTeam(m, t, dt);
  m.stepPlayers(dt, false);
  if (m.state === 'restart') { m.holdRestart(dt); return; }
  const good = stepKick(m, dt, s.end);
  if (good === undefined) return;
  const saved = !good && m.ball.lastTouch?.role === ROLE.GK;
  s.over = m.time;
  if (good) { s.goals++; s.run = 0; } else if (saved) { s.saved++; s.run++; } // wide doesn't count
  m.emit('spot', { player: m.lastKick.player, team: 1, good, saved, won: false });
}
