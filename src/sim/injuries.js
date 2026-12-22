// Injuries: from a bad challenge or tired legs. A knock slows someone down for
// a while. An injury halves everything they are good at until they are taken
// off, and in a league it costs them the next match. Not in the cage or in practice.
import { ROLE } from './player.js';

const KNOCK = 40; // seconds
const BAD = 0.35; // how often it is more than a knock

/** `risk`: the chance that this hurts `p`. */
export function injure(m, p, risk) {
  if (!m.opts.injuries || m.cage || m.opts.practice || p.hurt === 'injury' || m.luck() >= risk) return null;
  p.hurt = m.luck() < BAD ? 'injury' : 'knock';
  p.hurtFor = KNOCK;
  const bad = p.hurt === 'injury';
  p.stun = Math.max(p.stun, bad ? 2.5 : 1.4);
  if (bad) p.attrs = Object.fromEntries(Object.entries(p.attrs).map(([k, v]) => [k, v / 2]));
  if (m.ball.owner === p) m.ball.owner = null;
  m.emit('injury', { team: p.team, name: p.name, number: p.number, bad });
  return p.hurt; // what they got just now
}

/** Pulled up at a sprint: only when the legs are going. Asked every few seconds. */
export function strains(m) {
  for (const p of m.players) if (p.role !== ROLE.GK && p.vel.lenXZ() > 6.5) injure(m, p, (1 - p.fit) * 0.0025);
}
