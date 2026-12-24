import { V3, clamp } from './vec.js';
import {
  G, BALL_R, BALL_DRAG, BALL_MAGNUS, BALL_RESTITUTION, BALL_ROLL_DECEL,
  HALF_L, HALF_W, GOAL_W, GOAL_H, GOAL_DEPTH, POST_R, POST_RESTITUTION, BOARD_X, BOARD_Z,
  ARENA, CAGE_H,
} from './constants.js';

const tmp = new V3();
const tmp2 = new V3();

// Goal frame segments (posts + crossbar) for both ends, per arena.
let frame = null, frameArena = null;
function goalFrame() {
  if (frameArena === ARENA) return frame;
  frameArena = ARENA;
  frame = [];
  for (const s of [-1, 1]) {
    const gx = s * HALF_L;
    frame.push([new V3(gx, 0, -GOAL_W / 2), new V3(gx, GOAL_H, -GOAL_W / 2)]);
    frame.push([new V3(gx, 0, GOAL_W / 2), new V3(gx, GOAL_H, GOAL_W / 2)]);
    frame.push([new V3(gx, GOAL_H, -GOAL_W / 2), new V3(gx, GOAL_H, GOAL_W / 2)]);
  }
  return frame;
}

function closestOnSegment(p, a, b, out) {
  const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z;
  const t = clamp(((p.x - a.x) * abx + (p.y - a.y) * aby + (p.z - a.z) * abz) /
    (abx * abx + aby * aby + abz * abz), 0, 1);
  return out.set(a.x + abx * t, a.y + aby * t, a.z + abz * t);
}

export const GRASS_GRIP = 0.25;

export class Ball {
  constructor() {
    this.pos = new V3(0, BALL_R, 0);
    this.prev = new V3(0, BALL_R, 0);
    this.vel = new V3();
    this.spin = new V3(); // angular velocity, rad/s (world axes)
    this.grip = GRASS_GRIP; // how much sidespin bends it along the grass; set by each kick
    this.slow = 0; // extra braking on the grass until the next touch (m/s^2): a ball knocked away by a slide doesn't run for ever
    this.owner = null; // player currently dribbling
    this.lastTouch = null; // last player to touch
    this.events = []; // 'bounce' | 'post' | 'net' | 'board' | 'cage', consumed by audio/match
  }

  reset(x = 0, z = 0) {
    this.pos.set(x, BALL_R, z);
    this.prev.copy(this.pos);
    this.vel.set(0, 0, 0);
    this.spin.set(0, 0, 0); this.slow = 0;
    this.owner = null;
  }

  step(dt) {
    const v = this.vel;
    this.prev.copy(this.pos);
    const grounded = this.pos.y <= BALL_R + 0.002 && v.y <= 0.01;

    if (!grounded) v.y -= G * dt;

    // Quadratic air drag
    const sp = v.len();
    if (sp > 0) v.addScaled(v, -BALL_DRAG * sp * dt);

    // Magnus effect (curl / dip / float). Only meaningful in the air.
    if (!grounded) {
      tmp.copy(this.spin).cross(v);
      v.addScaled(tmp, BALL_MAGNUS * dt);
      this.spin.scale(1 - 0.25 * dt);
    } else {
      // On grass sidespin still bends the ball slightly, then dies quickly.
      tmp.copy(this.spin).cross(v);
      tmp.y = 0;
      v.addScaled(tmp, BALL_MAGNUS * this.grip * dt);
      this.spin.scale(1 - 2.5 * dt);
      // Rolling resistance
      const h = v.lenXZ();
      if (h > 0) {
        const dec = Math.min(h, (BALL_ROLL_DECEL + this.slow + 0.05 * h) * dt);
        v.x -= (v.x / h) * dec;
        v.z -= (v.z / h) * dec;
      }
      v.y = 0;
    }

    this.pos.addScaled(v, dt);

    // Ground bounce
    if (this.pos.y < BALL_R) {
      this.pos.y = BALL_R;
      if (v.y < -1.2) {
        v.y = -v.y * BALL_RESTITUTION;
        // Friction at contact: backspin checks the ball, topspin kicks it on.
        const fr = 0.82;
        v.x *= fr; v.z *= fr;
        // Spin about horizontal axes converts into forward/backward velocity.
        v.x += -this.spin.z * BALL_R * 0.25;
        v.z += this.spin.x * BALL_R * 0.25;
        this.spin.x *= 0.5; this.spin.z *= 0.5;
        this.events.push({ type: 'bounce', strength: -v.y });
      } else {
        v.y = 0;
      }
    }

    this.collideFrame();
    this.collideNets();
    this.collideBoards();
  }

  collideFrame() {
    for (const [a, b] of goalFrame()) {
      closestOnSegment(this.pos, a, b, tmp);
      tmp2.copy(this.pos).sub(tmp);
      const d = tmp2.len();
      const minD = BALL_R + POST_R;
      if (d < minD && d > 1e-6) {
        tmp2.scale(1 / d);
        this.pos.copy(tmp).addScaled(tmp2, minD + 0.001);
        const vn = this.vel.dot(tmp2);
        if (vn < 0) {
          this.vel.addScaled(tmp2, -(1 + POST_RESTITUTION) * vn);
          this.spin.scale(0.4);
          this.events.push({ type: 'post', strength: -vn });
        }
      }
    }
  }

  // The nets: soft planes behind each goal. Ball entering from the front gets
  // caught; ball hitting from the outside bounces off the side netting.
  collideNets() {
    const p = this.pos, q = this.prev, v = this.vel;
    for (const s of [-1, 1]) {
      const gx = s * HALF_L;
      if (!(s * (p.x - gx) > 0) && !(s * (q.x - gx) > 0)) continue; // in front of the line, as nearly always
      const depthX = gx + s * GOAL_DEPTH;
      const inDepth = (x) => s * (x - gx) > 0 && s * (x - depthX) < 0;
      const hw = GOAL_W / 2;

      // back net
      if (Math.abs(p.z) < hw + 0.2 && p.y < GOAL_H + 0.1 && s * (p.x - (depthX - s * BALL_R)) > 0 && s * (q.x - depthX) < 0) {
        p.x = depthX - s * BALL_R;
        if (s * v.x > 0) { v.x *= -0.15; v.y *= 0.4; v.z *= 0.4; this.spin.scale(0.2); this.events.push({ type: 'net', strength: 1 }); }
      }
      // side nets (both from inside and outside)
      for (const side of [-1, 1]) {
        const zPlane = side * hw;
        if ((inDepth(p.x) || inDepth(q.x)) && p.y < GOAL_H) {
          const wasIn = Math.abs(q.z) < hw;
          const isIn = Math.abs(p.z) < hw;
          if (Math.sign(p.z) === side || Math.sign(q.z) === side) {
            if (wasIn && !isIn) { p.z = zPlane - side * BALL_R; v.z *= -0.15; v.x *= 0.5; this.events.push({ type: 'net', strength: 0.6 }); }
            else if (!wasIn && isIn) { p.z = zPlane + side * BALL_R; v.z *= -0.3; v.x *= 0.6; this.events.push({ type: 'net', strength: 0.4 }); }
          }
        }
      }
      // roof net
      if (inDepth(p.x) && Math.abs(p.z) < hw) {
        const wasBelow = q.y < GOAL_H;
        const isBelow = p.y < GOAL_H;
        if (wasBelow && !isBelow) { p.y = GOAL_H - BALL_R; v.y *= -0.1; v.x *= 0.5; v.z *= 0.5; }
        else if (!wasBelow && isBelow && s * (q.x - gx) > 0) { p.y = GOAL_H + BALL_R; v.y *= -0.3; v.x *= 0.7; this.events.push({ type: 'net', strength: 0.4 }); }
      }
    }
  }

  // Cage walls and roof: lively rebounds, open only at the goal mouths.
  collideCage() {
    const p = this.pos, v = this.vel;
    const hit = (axis, limit, keep) => {
      const s = Math.sign(p[axis]);
      p[axis] = s * limit;
      if (v[axis] * s <= 0) return;
      const strength = Math.abs(v[axis]);
      v.scale(0.94);
      v[axis] *= -keep;
      if (strength > 1) this.events.push({ type: 'cage', strength });
    };
    if (Math.abs(p.z) > HALF_W - BALL_R) hit('z', HALF_W - BALL_R, 0.72);
    const inMouth = Math.abs(p.z) < GOAL_W / 2 && p.y < GOAL_H;
    if (Math.abs(p.x) > HALF_L - BALL_R && !inMouth) hit('x', HALF_L - BALL_R, 0.72);
    if (p.y > CAGE_H - BALL_R) { p.y = CAGE_H - BALL_R; if (v.y > 0) v.y *= -0.3; }
  }

  collideBoards() {
    if (ARENA === 'cage') { this.collideCage(); return; }
    const p = this.pos, v = this.vel;
    if (Math.abs(p.x) > BOARD_X && p.y < 1.0) { p.x = Math.sign(p.x) * BOARD_X; v.x *= -0.4; this.events.push({ type: 'board', strength: Math.abs(v.x) }); }
    if (Math.abs(p.z) > BOARD_Z && p.y < 1.0) { p.z = Math.sign(p.z) * BOARD_Z; v.z *= -0.4; this.events.push({ type: 'board', strength: Math.abs(v.z) }); }
  }
}

// Scratch ball for the trajectory solver.
const PREDICT_BALL = new Ball();

// Shoot a ball from `from` at `speed` with heading toward `target`, and solve
// for the launch elevation that makes the ball pass through `target`,
// accounting for gravity and drag (via a short simulation + bisection).
// Returns the elevation in radians (null if out of range: then the caller
// uses a max-range angle).
export function solveElevation(from, target, speed, spin = null) {
  const dx = target.x - from.x, dz = target.z - from.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.5) return 0;
  const hx = dx / dist, hz = dz / dist;
  const sim = PREDICT_BALL;
  const heightAt = (elev) => {
    sim.pos.copy(from); sim.prev.copy(from);
    sim.vel.set(hx * Math.cos(elev) * speed, Math.sin(elev) * speed, hz * Math.cos(elev) * speed);
    if (spin) sim.spin.copy(spin); else sim.spin.set(0, 0, 0);
    let travelled = 0, t = 0;
    const dt = 1 / 60;
    while (t < 4) {
      const px = sim.pos.x, pz = sim.pos.z;
      sim.step(dt);
      t += dt;
      travelled += Math.hypot(sim.pos.x - px, sim.pos.z - pz);
      if (travelled >= dist) { sim.events.length = 0; return sim.pos.y; }
      if (sim.vel.lenXZ() < 0.5) break;
    }
    sim.events.length = 0;
    return -100; // never reaches
  };
  // Low trajectory: search between -10deg and 40deg (height is monotonic there)
  let lo = -0.18, hi = 0.7;
  if (heightAt(hi) < target.y) return null;
  if (heightAt(lo) > target.y) return lo;
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) / 2;
    if (heightAt(mid) < target.y) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}
