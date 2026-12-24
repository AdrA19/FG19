// Injuries: from a bad challenge or tired legs. A knock slows someone down for
// a while. An injury halves everything they are good at until they are taken
// off, and in a league it costs them the next match. Not in the cage or in practice.
import { ROLE } from './player.js';

const KNOCK = 40; // seconds
const HURTS = 0.8, BAD = 0.95; // how hard it has to be for a knock, and for an injury
const WORN = 3; // times in a row that somebody was seen sprinting on nothing

/** How hard `by` hits `on`, about 0 to 1: how fast they meet, worse from behind and with a slide. */
export function impact(by, on, slide) {
  const dx = by.pos.x - on.pos.x, dz = by.pos.z - on.pos.z, behind = Math.cos(on.yaw) * dx + Math.sin(on.yaw) * dz < -0.4 * Math.hypot(dx, dz);
  return (Math.hypot(by.vel.x - on.vel.x, by.vel.z - on.vel.z) - 4.5) / 9 + (behind ? 0.12 : 0) - (slide ? 0 : 0.35);
}
/** `force`: how hard it was; see impact. No luck in it. */
export function injure(m, p, force) {
  if (!m.opts.injuries || m.cage || m.opts.practice || p.hurt === 'injury' || force < HURTS) return null;
  p.hurt = force >= BAD ? 'injury' : 'knock';
  p.hurtFor = KNOCK;
  const bad = p.hurt === 'injury';
  p.stun = Math.max(p.stun, bad ? 2.5 : 1.4);
  if (bad) p.attrs = Object.fromEntries(Object.entries(p.attrs).map(([k, v]) => [k, v / 2]));
  if (m.ball.owner === p) m.ball.owner = null;
  m.emit('injury', { team: p.team, name: p.name, number: p.number, bad });
  return p.hurt; // what they got just now
}

/** Pulled up at a sprint: for who keeps sprinting late in the match with nothing left. Asked every few seconds. */
export function strains(m) {
  for (const p of m.players) {
    p.worn = p.role !== ROLE.GK && p.input.sprint && p.fit < 0.5 && p.breath < 0.08 ? (p.worn || 0) + 1 : 0;
    if (p.worn >= WORN) { p.worn = 0; injure(m, p, HURTS); }
  }
}
