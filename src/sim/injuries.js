// Injuries: from a bad challenge or tired legs. Either way everything
// they are good at is halved: after a knock for a while, after an injury until they
// are taken off, and in a league it costs them the next match. Not in the cage or in practice.
import { ROLE } from './player.js';
import { HALF_W } from './constants.js';

const KNOCK = 40; // seconds
const HURTS = 0.8, BAD = 0.95; // how hard it has to be for a knock, and for an injury
const AGAIN = 0.25; // and how much harder for each one there has been in the match: more than one or two is no fun
const CARE = 2.6; // seconds with the medic
const WORN = 4; // times in a row that somebody was seen sprinting on nothing

/** How hard `by` hits `on`, about 0 to 1: how fast they meet, worse from behind and with a slide. */
export function impact(by, on, slide) {
  const dx = by.pos.x - on.pos.x, dz = by.pos.z - on.pos.z, behind = Math.cos(on.yaw) * dx + Math.sin(on.yaw) * dz < -0.4 * Math.hypot(dx, dz);
  return (Math.hypot(by.vel.x - on.vel.x, by.vel.z - on.vel.z) - 5) / 9 + (behind ? 0.12 : 0) - (slide ? 0 : 0.35);
}
/** In a career some get hurt more easily than others: 1 to 5 (see proneOf in career.js), 3 for everybody elsewhere. */
const prone = (m, p) => m.prone?.(p.squad) ?? 3;
/** `force`: how hard it was; see impact. No luck in it. */
export function injure(m, p, force) {
  force += 0.05 * (prone(m, p) - 3) - AGAIN * (m.hurts || 0);
  if (!m.opts.injuries || m.cage || m.opts.practice || p.hurt === 'injury' || force < HURTS) return null;
  m.hurts = (m.hurts || 0) + 1;
  p.hurt = force >= BAD ? 'injury' : 'knock';
  p.hurtFor = KNOCK; p.care = null;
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
    if (p.worn >= WORN + 3 - prone(m, p)) { p.worn = 0; injure(m, p, HURTS - 0.05 * (prone(m, p) - 3) + 0.01); } // only ever a knock
  }
}

/** Once a knock has lasted its time the medic runs on, they sit down for a moment away from the ball, and are as good as before. */
export function tend(m, dt) {
  for (const p of m.players) {
    if (p.hurt !== 'knock' || p.hurtFor > 0) { p.care = null; continue; }
    if (!p.care) { // care: seconds until the medic is there, and whether they are being seen to
      p.care = { in: 1 + Math.max(0, HALF_W - Math.abs(p.pos.z)) / 9, down: false };
      m.emit('medic', { team: p.team, name: p.name });
    }
    p.care.in -= dt;
    if (p.care.down ? p.stun <= 0 : p.care.in < -20) { p.hurt = p.care = null; p.halve(false); } // or never a quiet moment: it has worn off by now
    else if (!p.care.down && p.care.in <= 0 && p.onGround && p.stun <= 0 && p.slide <= 0 && !p.holding && m.ball.owner !== p && (m.state !== 'play' || p.pos.distXZ(m.ball.pos) > 10) && m.restart?.taker !== p) { p.care.down = true; p.stun = CARE; }
  }
}
