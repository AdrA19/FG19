// Injuries: from a bad challenge or tired legs. Either way everything
// they are good at is halved: after a knock for a while, after an injury until they
// are taken off, and in a league it costs them the next match. Not in the cage or in practice.
import { ROLE } from './player.js';

const KNOCK = 40; // seconds
const HURTS = 0.8, BAD = 0.95; // how hard it has to be for a knock, and for an injury
const AGAIN = 0.25; // and how much harder for each one there has been in the match: more than one or two is no fun
const WORN = 4; // times in a row that somebody was seen sprinting on nothing

/** How hard `by` hits `on`, about 0 to 1: how fast they meet, worse from behind and with a slide. */
export function impact(by, on, slide) {
  const dx = by.pos.x - on.pos.x, dz = by.pos.z - on.pos.z, behind = Math.cos(on.yaw) * dx + Math.sin(on.yaw) * dz < -0.4 * Math.hypot(dx, dz);
  return (Math.hypot(by.vel.x - on.vel.x, by.vel.z - on.vel.z) - 5) / 9 + (behind ? 0.12 : 0) - (slide ? 0 : 0.35);
}
/** `force`: how hard it was; see impact. No luck in it. */
export function injure(m, p, force) {
  force -= AGAIN * (m.hurts || 0);
  if (!m.opts.injuries || m.cage || m.opts.practice || p.hurt === 'injury' || force < HURTS) return null;
  m.hurts = (m.hurts || 0) + 1;
  p.hurt = force >= BAD ? 'injury' : 'knock';
  p.hurtFor = KNOCK;
  p.halve(true);
  const bad = p.hurt === 'injury';
  p.stun = Math.max(p.stun, bad ? 2.5 : 1.4);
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
