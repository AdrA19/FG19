// After a goal: who celebrates how. What each one looks like is in render/cheers.js.
import { V3, angleDiff } from './vec.js';
import { ROLE } from './player.js';

export const CHEER = 4.2; // seconds
/** What the scorer can do. The order matters: players send the number to a friend online. */
export const MOVES = ['aeroplane', 'pump', 'jump', 'knees', 'spin', 'flip', 'dance', 'robot', 'folded', 'hush', 'sky', 'baby', 'salute', 'bow', 'pressups', 'heart'];
/** What the others do: happy for them, or not at all. */
export const OTHERS = ['clap', 'hug', 'despair', 'hips'];
export const KINDS = [...MOVES, ...OTHERS];
const HAPPY = ['pump', 'jump', 'clap', 'hug'], SAD = ['despair', 'hips', 'hips'];
const GRIP = 4.5; // m/s² of a slide on the knees

/** Goal: everybody gets something to do. A different one every time, until all have had their turn. */
export function celebrate(m, teamId, scorer) {
  const turn = (m.opts.seed || 0) + m.goals.length * 5 + (scorer?.squad || 0) * 16;
  for (const p of m.players) {
    p.celebrate = CHEER;
    const kind = p === scorer ? MOVES[turn % MOVES.length] : (p.team === teamId ? HAPPY : SAD)[p.index % (p.team === teamId ? 4 : 3)];
    p.cheer = KINDS.indexOf(kind);
    if (p !== scorer) continue;
    // On your knees you go as fast as you came. The computer's players take a run-up.
    const v = p.vel.lenXZ(), ahead = v > 2 && Math.abs(angleDiff(p.yaw, Math.atan2(p.vel.z, p.vel.x))) < 0.9;
    p.glide = kind !== 'knees' ? null : ahead || p.isHuman ? new V3(p.vel.x, 0, p.vel.z) : new V3(Math.cos(p.yaw) * 6.5, 0, Math.sin(p.yaw) * 6.5);
    if (p.glide && !ahead && p.isHuman) p.glide.set(0, 0, 0);
  }
  m.star = scorer;
}

/** Where they go while it lasts: the scorer's team runs to the scorer. You stay where you are. */
export function revel(m, p) {
  const { star } = m, { input } = p, t = CHEER - p.celebrate;
  if (p.celebrate <= 0 || !star) return;
  if (p === star) {
    const v = p.glide ? p.glide.lenXZ() - GRIP * t : 0;
    if (v > 0.1) { input.sprint = true; input.move.copy(p.glide).scale(Math.min(1, v / p.maxSpeed(false)) / p.glide.lenXZ()); }
    else if (KINDS[p.cheer] === 'aeroplane' && !p.isHuman) { const a = p.yaw + 0.35; input.faceYaw = null; input.move.set(Math.cos(a) * 0.95, 0, Math.sin(a) * 0.95); }
    return;
  }
  if (p.team !== star.team || p.isHuman || p.role === ROLE.GK) return;
  // Around the scorer, each on their own side, with room for a flip.
  const dx = star.pos.x - p.pos.x, dz = star.pos.z - p.pos.z, d = Math.hypot(dx, dz), room = 2.1 + (p.index % 3) * 0.35;
  if (d > room && t > 0.15 + (p.index % 4) * 0.12) {
    const k = Math.min(1, (d - room) / 1.5) / d;
    input.sprint = d > 5; input.move.set(dx * k, 0, dz * k); input.faceYaw = null;
  }
  if (d < room + 1) input.faceYaw = Math.atan2(dz, dx);
}
