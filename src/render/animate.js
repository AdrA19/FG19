// Turns a simulated player into joint angles. No Three.js here, so the gait can
// be tested in Node.
//
// Legs are driven by foot paths: on the ground a foot moves back exactly as fast
// as the player moves forward, so it stays planted, and the hip and knee follow
// by inverse kinematics. Everything else (kicks, slides, dives, falls) is a pose
// layer faded in and out over the run, so nothing snaps.
//
// Local axes: +x front, +y up, +z the player's right. Leg/arm 0 is the left one.

import { CHEER, KINDS } from '../sim/celebrate.js';
import { fun } from '../fun.js';
import { cheerPose, isWhole, sillier, sillyPose } from './cheers.js';
import { strideRate, DIVE_BASE, TRIP_TIME, TRIP_FALL, SKILL_TIME } from '../sim/player.js';

export const HIP_Y = 0.95, HIP_DROP = 0.06, THIGH = 0.44, SHIN = 0.41, ANKLE_Y = 0.075;
const TAU = Math.PI * 2;
const { min, max, sin, cos, abs, PI, exp, hypot } = Math;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => max(a, min(b, v));
const wrap = (a) => a - TAU * Math.round(a / TAU);
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** Piecewise curve through [t, value] points, eased between them. */
function curve(points, t) {
  if (t <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [b, vb] = points[i];
    if (t <= b) { const [a, va] = points[i - 1]; return lerp(va, vb, smooth(a, b, t)); }
  }
  return points[points.length - 1][1];
}
/** Straight-line table lookup. */
function table(points, x) {
  if (x <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [b, vb] = points[i];
    if (x <= b) { const [a, va] = points[i - 1]; return lerp(va, vb, (x - a) / (b - a)); }
  }
  return points[points.length - 1][1];
}

/** Share of a stride that each foot spends on the ground. */
const DUTY = [[0, 0.64], [1.5, 0.62], [4, 0.37], [7, 0.26], [9.5, 0.22]], LIFT = [[0, 0.05], [1.5, 0.07], [4, 0.2], [7, 0.36], [9.5, 0.46]]; // LIFT: how high the feet come (m)
const duty = (v) => table(DUTY, v);

// Body offset and lean, pelvis, waist and chest, then legs (abduct, twist, hip,
// knee, ankle, toe) and arms (out, twist, swing, elbow).
const TRUNK = ['bx', 'by', 'brx', 'bry', 'brz', 'px', 'py', 'pz', 'sx', 'sy', 'sz', 'cx', 'cy', 'cz'];
const LEG = ['a', 'w', 'h', 'k', 'f', 't'], ARM = ['o', 'w', 's', 'e'];
const legKeys = [0, 1].map((i) => LEG.map((k) => `l${i}${k}`));
const armKeys = [0, 1].map((i) => ARM.map((k) => `a${i}${k}`));
const KEYS = [...TRUNK, ...legKeys.flat(), ...armKeys.flat()];
const blank = () => Object.fromEntries(KEYS.map((k) => [k, 0]));

function mix(out, pose, w, keys = KEYS) {
  if (w <= 0.001) return;
  for (const k of keys) if (pose[k] !== undefined) out[k] += (pose[k] - out[k]) * w;
}

/** Put leg `i`'s ankle at (x, y, z) from its hip joint, with the foot pitched. */
function solveLeg(out, i, x, y, z, pitch, toe = 0) {
  const down = hypot(y, z);
  const d = clamp(hypot(x, down), 0.3, THIGH + SHIN - 0.004);
  const knee = PI - Math.acos(clamp((THIGH * THIGH + SHIN * SHIN - d * d) / (2 * THIGH * SHIN), -1, 1));
  const lift = Math.acos(clamp((THIGH * THIGH + d * d - SHIN * SHIN) / (2 * THIGH * d), -1, 1));
  const hip = Math.atan2(x, down) + lift;
  out[`l${i}a`] = Math.atan2(-z, -y);
  out[`l${i}w`] = 0;
  out[`l${i}h`] = hip; out[`l${i}k`] = -knee;
  out[`l${i}f`] = clamp(pitch - hip + knee, -1.1, 0.7);
  out[`l${i}t`] = toe;
}

/** Where a foot is through one stride: along the run (m), height (m), pitch, toe bend. */
function footPath(u, g) {
  const { d, stride, lift, run } = g;
  if (u < d) {
    const s = u / d, up = smooth(0.5, 1, s) * lerp(0.45, 0.85, run);
    // Rolling over the toes: the heel rises while the toes stay down.
    return [stride * (0.5 - s), sin(up) * 0.115, (1 - smooth(0, 0.25, s)) * lerp(0.28, 0.05, run) - up, up];
  }
  const w = (u - d) / (1 - d);
  const off = lerp(0.45, 0.85, run);
  const go = smooth(0, 1, w) * 0.75 + w * 0.25;
  return [
    stride * (go - 0.5) + sin(PI * w * w) * 0.1 * run,
    sin(PI * w ** 0.72) * lift + sin(off) * 0.115 * (1 - smooth(0, 0.45, w)),
    curve([[0, -off], [0.3, -off - 0.45 * run], [0.8, 0.1], [1, lerp(0.28, 0.05, run)]], w),
    off * (1 - smooth(0, 0.3, w)),
  ];
}

const KICK_TIME = { touch: 0.26, tackle: 0.6, header: 0.45, throw: 0.5, pass: 0.46 };
const FALL = {
  bx: -0.45, by: -0.0, brz: -1.4, brx: 0, px: 0, py: 0.15, pz: 0, sz: 0.12, cz: 0.12, sx: 0, cx: 0, sy: 0, cy: 0.1,
  l0a: 0.1, l0h: 0.25, l0k: -0.85, l0f: -0.7, l0t: 0, l1a: -0.12, l1h: -0.05, l1k: -0.2, l1f: -0.9, l1t: 0, l0w: 0, l1w: 0,
  a0o: 0.5, a0s: 1.75, a0e: 1.3, a1o: 0.6, a1s: 1.45, a1e: 1.2, a0w: 0, a1w: 0,
};
// Ankles broken: the legs cross and buckle, arms out for balance, then down on the backside.
const BUCKLE = {
  bx: 0.02, by: -0.03, brx: 0.3, brz: 0.22, px: 0, py: 0.35, pz: 0, sx: -0.3, sy: -0.4, sz: 0.05, cx: -0.2, cy: -0.3, cz: 0,
  l0a: -0.34, l0w: 0.7, l0h: 0.5, l0k: -1.0, l0f: 0.25, l0t: 0, l1a: -0.3, l1w: -0.6, l1h: 0.05, l1k: -0.55, l1f: 0.35, l1t: 0,
  a0o: 1.5, a0w: 0, a0s: 0.5, a0e: 0.4, a1o: 1.2, a1w: 0, a1s: -0.5, a1e: 0.7,
};
const SEAT = {
  bx: 0.1, by: -0.75, brx: 0, brz: 0.42, px: 0, py: 0, pz: 0, sx: 0, sy: 0.1, sz: 0.05, cx: 0, cy: 0.1, cz: 0,
  l0a: 0.16, l0w: 0, l0h: 1.12, l0k: -0.2, l0f: 0.1, l0t: 0, l1a: 0.2, l1w: 0, l1h: 1.75, l1k: -1.45, l1f: 0.1, l1t: 0,
  a0o: 0.35, a0w: 0, a0s: -1.0, a0e: 0.1, a1o: 0.35, a1w: 0, a1s: -1.0, a1e: 0.1,
};
const SLIDE = {
  bx: 0.5, by: -0.37, brx: 0.12, brz: 0.95, px: 0, py: -0.15, pz: 0, sz: -0.25, cz: -0.3, sx: 0, cx: 0, sy: 0.15, cy: 0.2,
  l0a: 0.12, l0w: 0, l0h: 1.0, l0k: -1.75, l0f: -0.3, l0t: 0, l1a: -0.06, l1w: 0, l1h: 0.6, l1k: -0.06, l1f: 0.25, l1t: 0,
  a0o: 0.7, a0w: 0, a0s: -0.75, a0e: 0.2, a1o: 0.95, a1w: 0, a1s: 0.5, a1e: 0.6,
};
const HOLD = { a0o: -0.12, a0w: 0, a0s: 0.6, a0e: 1.35, a1o: -0.12, a1w: 0, a1s: 0.6, a1e: 1.35, sz: -0.06, cz: -0.06 };
const OVER = { a0o: 0.02, a0w: 0, a0s: 2.72, a0e: 0.62, a1o: 0.02, a1w: 0, a1s: 2.72, a1e: 0.62, sz: 0.06, cz: 0.08 }; // a throw-in
const JUMP = {
  l0a: 0.06, l0h: 0.45, l0k: -0.95, l0f: -0.5, l0t: 0, l1a: -0.06, l1h: 0.05, l1k: -0.75, l1f: -0.6, l1t: 0,
  a0o: 0.75, a0s: 0.6, a0e: 0.9, a1o: 0.75, a1s: 0.6, a1e: 0.9, sz: 0.06, cz: 0.08,
};
// Worn out: bent over, hands on the knees.
const PUFFED = {
  bx: -0.17, by: -0.08, pz: -0.45, sz: -0.45, cz: -0.35, sx: 0, cx: 0, l0h: 0.87, l0k: -0.68, l0f: 0.26, l1h: 0.87, l1k: -0.68, l1f: 0.26,
  a0o: 0.04, a0w: 0, a0s: 0.86, a0e: 0.06, a1o: 0.04, a1w: 0, a1s: 0.86, a1e: 0.06,
};

// With the meme sounds on: arms straight back in a sprint, for some of them.
const NINJA = { a0o: 0.28, a0w: 0, a0s: -1.25, a0e: 0.04, a1o: 0.28, a1w: 0, a1s: -1.25, a1e: 0.04, sz: -0.3, cz: -0.22 };
// Hurt: sitting on the grass, both hands on a knee. And the medic next to them, on one knee.
const ACHE = { ...SEAT, brz: 0.46, sz: -0.05, cz: -0.12, a0o: -0.1, a0w: 0.25, a0s: 1.25, a0e: 0.55, a1o: 0.05, a1w: -0.1, a1s: 1.3, a1e: 0.5 };
const KNEEL = {
  bx: 0, by: -0.39, brx: 0, brz: 0, px: 0, py: 0, pz: 0, sx: 0, sy: 0, sz: -0.26, cx: 0, cy: 0, cz: -0.2,
  l0a: 0.08, l0w: 0, l0h: 1.5, l0k: -1.5, l0f: 0, l0t: 0, l1a: -0.05, l1w: 0, l1h: 0, l1k: -1.57, l1f: -0.9, l1t: 0,
};
// Rolling over the grass, stretched out.
const LOG = { by: 0.17, brz: -PI / 2, px: 0, py: 0, pz: 0, sx: 0, sy: 0, sz: 0, cx: 0, cy: 0, cz: 0, a0o: 0.1, a0w: 0, a0s: 2.9, a0e: 0.2, a1o: 0.1, a1w: 0, a1s: 2.9, a1e: 0.2, l0a: 0.04, l0h: 0, l0k: -0.1, l0f: -0.9, l1a: -0.04, l1h: 0, l1k: -0.1, l1f: -0.9 };

export class Animator {
  constructor(player) {
    this.p = player;
    this.pose = blank();
    this.idle = blank();
    this.w = { puffed: 0, move: 0, fall: 0, buckle: 0, seat: 0, slide: 0, dive: 0, down: 0, hold: 0, over: 0, jump: 0, set: 0, cheer: 0, wait: 0, ninja: 0, ache: 0, kneel: 0, wind: 0, kick: 0, ready: 0, skill: 0 };
    this.vx = 0; this.vz = 0; this.ax = 0; this.az = 0; this.turn = 0;
    this.gx = 0; this.gz = 0;
    this.lastYaw = player.yaw;
    this.kick = null; // { t, kind, side, power }
    this.lastKickAnim = 0;
    this.diveSide = 1; this.lean = 1.2;
    this.lift = 0;
  }

  /** Fade a layer toward on/off; `rate` is per second. */
  fade(name, on, rate, dt) {
    this.w[name] += (Number(on) - this.w[name]) * (1 - exp(-rate * dt));
    return this.w[name];
  }

  /** ball: { x, y, z }; charge: 0..1 while the human holds a kick. */
  update(dt, time, ball = null, charge = 0) {
    const p = this.p, out = this.pose;
    const gk = p.role === 'GK';
    this.motion(dt);
    const v = hypot(this.gx, this.gz);
    const flying = p.dive > 0 || (gk && p.stun > 0 && !p.onGround);
    const tripped = p.trip > 0 && p.slide <= 0, down = tripped && p.trip < TRIP_TIME - TRIP_FALL && p.trip > 0.35;
    const floored = gk && !flying && !tripped && p.stun > 0.2 && p.onGround;
    const fallen = !gk && !tripped && p.stun > 0.6 && p.slide <= 0;
    const free = !flying && !floored && !fallen && !tripped && p.slide <= 0;

    const near = ball ? hypot(ball.x - p.pos.x, ball.z - p.pos.z) : 99;
    this.fade('ready', free && near < 16 && p.celebrate <= 0, 5, dt);
    this.stand(time);
    this.run(v, dt);
    mix(out, NINJA, this.fade('ninja', fun.on && free && !this.eyes && !p.holding && p.index % 3 === 1 && v > 6.6, 9, dt));
    mix(out, PUFFED, this.fade('puffed', free && !gk && v < 0.7 && near > 5 && p.breath < p.fit * (this.w.puffed > 0.5 ? 0.45 : 0.35) && p.celebrate <= 0, 4, dt));

    // Keeper's set position, holding the ball, celebrating, jumping.
    mix(out, this.keeperSet(time), this.fade('set', gk && free && !p.holding && v < 3 && near < 45 && p.celebrate <= 0, 8, dt));
    mix(out, HOLD, this.fade('hold', p.holding === true, 10, dt));
    mix(out, OVER, this.fade('over', p.holding === 'over', 18, dt));
    this.cheer(this.fade('cheer', p.celebrate > 0 && free, 7, dt), time);
    const bored = this.fade('wait', fun.on && fun.wait && free && !this.eyes && p.celebrate <= 0 && !p.holding && v < 0.4, 5, dt);
    if (bored > 0.002) mix(out, sillyPose(p.index % 2 ? 'floss' : 'griddy', time, time), bored); // the video referee takes long
    mix(out, JUMP, this.fade('jump', p.pos.y > 0.04 && free, 16, dt));
    this.skill(dt, free);
    this.strike(dt, v, charge, near < 2 ? ball : null);

    mix(out, SLIDE, this.fade('slide', p.slide > 0, p.slide > 0 ? 16 : 7, dt));
    mix(out, FALL, this.fade('fall', fallen && !p.sits, fallen ? 9 : 6, dt));
    const aches = this.fade('ache', p.sits === true && p.stun > 0.4 && p.slide <= 0 && !flying, 5, dt);
    if (aches > 0.002) { const { by } = out; mix(out, ACHE, aches); out.by = lerp(by, ACHE.by, aches ** 3); out.brz += 0.05 * sin(time * 4) * aches; out.cz -= 0.12 * aches; }
    const knee = this.fade('kneel', p.kneel === true, 8, dt);
    if (knee > 0.002) { const busy = 0.14 * sin(time * 7), { by } = out; mix(out, { ...KNEEL, a0o: 0.02, a0w: 0, a0s: 0.95 + busy, a0e: 0.6, a1o: 0.02, a1w: 0, a1s: 0.95 - busy, a1e: 0.6 - busy }, knee); out.by = lerp(by, KNEEL.by, knee ** 2); }
    mix(out, BUCKLE, this.fade('buckle', tripped && p.trip > TRIP_TIME - TRIP_FALL, 14, dt));
    mix(out, SEAT, this.fade('seat', down, down ? 11 : 6, dt));
    if (fun.on && !this.eyes) this.tumble(out, fallen, tripped);
    if (flying) { this.diveSide = p.diveSide; this.lean = p.diveDir.y || 1.2; }
    this.dive(this.fade('dive', flying || floored, flying ? 16 : 6, dt), this.fade('down', floored, 12, dt));

    // No joint turns faster than a real one could, whatever the game does.
    const shown = this.shown ||= { ...out };
    const most = 40 * dt;
    for (const k of ['brx', 'bry', 'brz']) if (abs(out[k] - shown[k]) > 4.5) shown[k] += TAU * Math.sign(out[k] - shown[k]); // all the way round is where it began
    for (const k of KEYS) shown[k] += clamp(out[k] - shown[k], -most, most);
    return shown;
  }

  /** Silly falls: round and round on the grass when knocked over, spinning like a top when the ankles go. */
  tumble(out, fallen, tripped) {
    const p = this.p;
    if (tripped) { // two turns, slower and slower, and sitting by the end of it
      const u = clamp((TRIP_TIME - p.trip) / 1.15, 0, 1);
      if (u < 1) out.bry += (p.index % 2 ? 1 : -1) * wrap(2 * TAU * (1 - (1 - u) ** 2));
    }
    if (!fallen || p.sits) { this.rolls = null; return; } // no joking while the medic is there
    this.rolls ||= { from: p.stun, turns: Math.max(1, Math.round((p.stun - 0.6) * 1.5)) };
    const { from, turns } = this.rolls, all = from - 0.6, u = (from - p.stun - 0.25) / (all - 0.4);
    if (all < 0.9 || u <= 0 || u >= 1) return;
    const k = min(1, 6 * u, 6 * (1 - u));
    out.brx += wrap(TAU * turns * u); mix(out, LOG, k); // about the length of the body
  }

  // Velocity in the player's own frame, acceleration and turning speed.
  motion(dt) {
    const p = this.p, c = cos(p.yaw), s = sin(p.yaw);
    const vx = p.vel.x * c + p.vel.z * s, vz = -p.vel.x * s + p.vel.z * c;
    if (dt <= 0) return;
    let dy = p.yaw - this.lastYaw;
    dy -= Math.round(dy / TAU) * TAU;
    this.lastYaw = p.yaw;
    const k = 1 - exp(-9 * dt);
    this.ax += (clamp((vx - this.vx) / dt, -14, 14) - this.ax) * k;
    // Sideways pull in a bend, plus plain side steps.
    this.az += (clamp((vz - this.vz) / dt + vx * (dy / dt), -14, 14) - this.az) * k;
    this.turn += (clamp(abs(dy) / dt, 0, 12) - this.turn) * k;
    this.vx = vx; this.vz = vz;
    // The stride eases toward sudden changes (tackles, restarts); steady running is exact.
    const e = 1 - exp(-16 * dt);
    this.gx += (vx - this.gx) * e; this.gz += (vz - this.gz) * e;
  }

  stand(time) {
    const p = this.p, o = this.idle, r = this.w.ready;
    const t = time * 1.6 + p.index * 1.7, sway = sin(t * 0.45) * (1 - r) * (p.role === 'GK' ? 1 : 1.7); // from one leg to the other
    const by = lerp(0.024, -0.045, r) + sin(t) * 0.004;
    for (const k of KEYS) o[k] = 0;
    o.by = by;
    const wide = lerp(0.035, 0.1, r);
    for (const i of [0, 1]) {
      const side = i ? 1 : -1;
      solveLeg(o, i, side * 0.035 * (p.index % 2 ? 1 : -1), ANKLE_Y - (HIP_Y - HIP_DROP + by), side * wide - sway * 0.03, 0);
      o[`a${i}o`] = lerp(0.13, 0.24, r) + sin(t + 0.6) * 0.012;
      o[`a${i}s`] = lerp(-0.02, 0.2, r);
      o[`a${i}e`] = lerp(0.42, 0.95, r);
    }
    o.px = sway * 0.045; o.sx = -sway * 0.05; o.cx = -sway * 0.02;
    o.sz = lerp(-0.015, -0.16, r) + sin(t) * 0.006; o.cz = lerp(-0.02, -0.1, r) + sin(t) * 0.014;
    Object.assign(this.pose, o);
  }

  run(v, dt) {
    const p = this.p, out = this.pose;
    const moving = max(smooth(0.12, 0.9, v), smooth(1.2, 3.5, this.turn) * 0.8);
    const w = this.fade('move', moving, 14, dt);
    if (w < 0.002) return;
    const run = smooth(1.6, 7, v), sprint = smooth(6.5, 9, v);
    const g = { d: duty(v), run, lift: table(LIFT, v) };
    g.stride = (v * g.d) / strideRate(v);
    const phase = p.animPhase / TAU;
    const fx = v > 0.05 ? this.gx / v : 1, fz = v > 0.05 ? this.gz / v : 0;
    const q = this.gait ||= blank();
    // Highest between steps when running, highest over the foot when walking.
    const bounce = cos(2 * TAU * (phase - g.d / 2));
    q.by = lerp(0.012, -0.03, run) + bounce * lerp(0.012, -0.03, run);
    const hipY = HIP_Y - HIP_DROP + q.by;
    for (const i of [0, 1]) {
      const side = i ? 1 : -1;
      const u = (((phase + i * 0.5) % 1) + 1) % 1;
      const [along, up, pitch, toe] = footPath(u, g);
      const back = -0.07 * run * max(0, fx);
      const z = side * lerp(0.02, -0.045, run * abs(fx)) + along * fz;
      solveLeg(q, i, along * fx + back, ANKLE_Y + up - hipY, z, pitch * lerp(0.35, 1, max(0, fx)), toe * max(0, fx));
      // Arms swing against the leg on the same side.
      const s = -cos(TAU * u - 0.35) * lerp(0.75, 1, max(0, fx));
      q[`a${i}s`] = s * lerp(0.22, 0.82, run) - 0.06 * run;
      q[`a${i}e`] = lerp(0.32, 1.45, run) + s * 0.3 * run;
      q[`a${i}o`] = lerp(0.12, 0.2, run) + abs(fz) * 0.2;
      q[`a${i}w`] = side * max(0, s) * 0.4 * run;
    }
    const c = cos(TAU * phase - 0.2);
    const yaw = lerp(0.07, 0.2, run) * fx;
    q.py = -c * yaw; q.sy = c * yaw * 1.1; q.cy = c * yaw * 1.15;
    q.px = sin(TAU * phase - 0.2) * lerp(0.035, 0.06, run); q.sx = -q.px * 0.7; q.cx = -q.px * 0.4;
    if (p.hurt) { const l = max(0, sin(TAU * phase)) * (p.hurt === 'injury' ? 0.2 : 0.1); q.sx += l; q.sz -= l * 0.5; q.cx -= l * 0.6; } // a limp: down on one side
    const lean = lerp(0.03, 0.15, run) * fx + sprint * 0.05 + clamp(this.ax * 0.016, -0.18, 0.2);
    q.pz = -lean * 0.3; q.sz = -lean * 0.5; q.cz = -lean * 0.45 - 0.03;
    q.brx = clamp(this.az * 0.017, -0.24, 0.24);
    // Keep the pelvis tilt from moving the feet.
    for (const i of [0, 1]) q[`l${i}h`] -= q.pz;
    mix(out, q, w);
  }

  keeperSet(time) {
    const q = this.setPose ||= blank();
    const by = -0.12 + sin(time * 4) * 0.008;
    q.by = by;
    for (const i of [0, 1]) {
      const side = i ? 1 : -1;
      solveLeg(q, i, 0.02, ANKLE_Y - (HIP_Y - HIP_DROP + by), side * 0.15, 0);
      q[`a${i}o`] = 0.42; q[`a${i}s`] = 0.42; q[`a${i}e`] = 0.95;
    }
    q.sz = -0.24; q.cz = -0.16;
    return q;
  }

  cheer(w, time) {
    this.whole = false;
    if (w < 0.002) return;
    const plain = KINDS[this.p.cheer] || 'pump', kind = fun.on && !(this.eyes && isWhole(sillier(plain))) ? sillier(plain) : plain, whole = isWhole(kind);
    this.whole = whole && this.p.celebrate > 0;
    // Through their own eyes the arms are enough.
    mix(this.pose, cheerPose(whole && this.eyes ? 'pump' : kind, CHEER - this.p.celebrate, time), w);
  }

  /** A step-over, a roulette, a rainbow flick or a drag-back (see Match.skill). */
  skill(dt, free) {
    const p = this.p, out = this.pose, on = free && p.skill !== 0 && p.skillKind > 0;
    if (on) this.move = { kind: p.skillKind, side: p.skill < 0 ? 0 : 1, t: SKILL_TIME[p.skillKind] - abs(p.skill) };
    const M = this.move;
    if (!M) return;
    const { kind, side: i, t } = M, j = 1 - i, out1 = i ? 1 : -1, u = clamp(t / (kind === 3 ? 0.55 : SKILL_TIME[kind]), 0, 1);
    const w = this.fade('skill', on && u < 1, on ? 26 : 14, dt);
    if (kind === 2 && on && !this.eyes) out.bry -= out1 * TAU * smooth(0, 1, u); // once round; a full turn is where it began
    if (w < 0.002) return;
    const q = {}, up = sin(PI * u);
    if (kind === 1) { // the foot goes round the front of the ball, from the inside out, and the body leans along
      const by = -0.05, floor = ANKLE_Y - (HIP_Y - HIP_DROP + by);
      q.by = by;
      solveLeg(q, i, 0.08 + 0.36 * up, floor + 0.16 * up, out1 * lerp(-0.2, 0.2, smooth(0.15, 0.85, u)), -0.15);
      q.brx = out1 * 0.12 * up; q.sx = out1 * 0.08 * up; q.sz = -0.16; q.cz = -0.1; q.cy = -out1 * 0.2 * up;
    } else if (kind === 2) { // low, arms out, the sole on the ball
      q.by = -0.06 * up;
      q[`l${i}h`] = 0.75 * up; q[`l${i}k`] = -0.95 * up; q[`l${i}f`] = 0.1;
      q.sz = -0.2 * up; q.cz = -0.12 * up;
    } else if (kind === 4) { // leaning back, the sole pulls the ball in
      q.by = -0.07 * up;
      q[`l${i}h`] = lerp(0.85, 0.25, smooth(0.2, 1, u)); q[`l${i}k`] = lerp(-0.7, -0.95, u); q[`l${i}f`] = 0.25;
      q.sz = 0.14 * up; q.cz = 0.06 * up;
    } else { // the ball rolls up one heel and off the other foot, over the back
      q[`l${i}h`] = curve([[0, 0.1], [0.35, -0.5], [0.7, -0.75], [1, 0]], u);
      q[`l${i}k`] = curve([[0, -0.4], [0.35, -1.2], [0.7, -1.9], [1, -0.5]], u);
      q[`l${i}f`] = -0.4;
      q.sz = -0.3 * up; q.cz = -0.22 * up;
    }
    q[`a${i}o`] = 0.35 + 0.45 * up; q[`a${j}o`] = 0.35 + 0.55 * up; q[`a${i}s`] = -0.15; q[`a${j}s`] = 0.3; q[`a${i}e`] = q[`a${j}e`] = 0.6;
    mix(out, q, w);
  }

  strike(dt, v, charge, ball) {
    const p = this.p, out = this.pose;
    // Winding up while the human holds the button, mostly when not running.
    const wind = this.fade('wind', charge > 0 ? 0.35 + 0.65 * charge : 0, 10, dt) * (1 - 0.75 * smooth(2, 6, v));
    if (wind > 0.002) mix(out, { l1h: -0.6, l1k: -1.25, l1f: -0.5, py: -0.25, sy: -0.15, cy: -0.25, a0o: 0.85, a0s: 0.35, a0e: 0.3, a1s: -0.5, a1e: 0.6, cz: 0.06 }, wind);

    if (p.kickAnim > this.lastKickAnim + 0.01) {
      const kind = p.kickKind || 'shot';
      this.kick = { t: 0, kind, side: p.kickSide > 0 ? 1 : 0, T: KICK_TIME[kind] || 0.58, to: ball ? clamp(-sin(p.yaw) * (ball.x - p.pos.x) + cos(p.yaw) * (ball.z - p.pos.z), -0.35, 0.35) : 0 };
    }
    this.lastKickAnim = p.kickAnim;
    const K = this.kick;
    if (K) { K.t += dt; if (K.t >= K.T) this.kick = null; }
    const w = this.fade('kick', !!this.kick, this.kick ? 40 : 11, dt);
    if (K) this.lastStrike = K;
    if (w < 0.002 || !this.lastStrike) return;
    const { t, kind, side } = this.lastStrike;
    const i = side, j = 1 - side, out1 = side ? 1 : -1;
    const q = {};
    let support = 0.55;
    if (kind === 'header') {
      const snap = curve([[0, 0.3], [0.08, -0.42], [0.45, -0.1]], t);
      Object.assign(q, { sz: snap * 0.6, cz: snap * 0.6, a0o: 0.7, a1o: 0.7, a0s: -snap, a1s: -snap, a0e: 0.9, a1e: 0.9 });
      support = 0;
    } else if (kind === 'throw') {
      const s = curve([[0, 2.9], [0.14, 1.7], [0.5, 0.8]], t);
      Object.assign(q, { a0o: 0.05, a1o: 0.05, a0s: s, a1s: s, a0e: 0.45, a1e: 0.45, sz: -0.12, cz: -0.15 });
      support = 0;
    } else if (kind === 'tackle') {
      // A lunge: down low on a bent standing leg, the other stretched out along
      // the ground to the ball, side of the foot first, arms wide for balance.
      const k = t / this.lastStrike.T, low = curve([[0, 0.25], [0.2, 1], [0.5, 0.95], [1, 0]], k);
      const by = -0.27 * low, floor = ANKLE_Y - (HIP_Y - HIP_DROP + by), hip = out1 * 0.1;
      const reach = curve([[0, 0], [0.2, 0.6], [0.5, 0.56], [1, 0.05]], k);
      q.bx = 0.1 * low; q.by = by;
      solveLeg(q, i, reach, floor + curve([[0, 0.12], [0.2, 0.035], [0.5, 0.02], [0.75, 0.08], [1, 0]], k), (this.lastStrike.to - hip) * low * 0.8, 0.22 * low);
      solveLeg(q, j, -0.3 * low, floor + 0.05 * low, -out1 * 0.07 * low, -0.55 * low);
      q[`l${i}w`] = -out1 * 0.8 * low; q[`l${j}w`] = out1 * 0.25 * low;
      q.px = 0; q.pz = 0; q.py = out1 * 0.28 * low; q.sy = -out1 * 0.2 * low; q.cy = -out1 * 0.3 * low;
      q.sx = out1 * 0.1 * low; q.cx = out1 * 0.08 * low; q.sz = -0.2 * low; q.cz = -0.16 * low;
      q[`a${i}o`] = 0.2 + 0.65 * low; q[`a${i}s`] = -0.6 * low; q[`a${i}e`] = 0.55;
      q[`a${j}o`] = 0.2 + 0.75 * low; q[`a${j}s`] = 0.65 * low; q[`a${j}e`] = 0.6;
    } else {
      const volley = kind === 'volley', pass = kind === 'pass', soft = kind === 'touch';
      const top = soft ? 0.45 : pass ? 0.72 : volley ? 1.75 : 1.4;
      const T = this.lastStrike.T;
      const k = t / T;
      q[`l${i}h`] = curve([[0, soft ? 0.05 : -0.2], [0.09, top * 0.4], [0.28, top], [0.5, top * 0.85], [1, 0.25]], k);
      q[`l${i}k`] = curve([[0, soft ? -0.5 : -1.05], [0.12, -0.3], [0.26, -0.06], [0.5, -0.25], [1, -0.6]], k);
      q[`l${i}f`] = pass ? 0.05 : soft ? -0.2 : curve([[0, -0.75], [0.3, -0.7], [1, -0.1]], k);
      q[`l${i}t`] = 0;
      q[`l${i}w`] = pass ? -out1 * 0.85 : 0; // side of the foot
      q[`l${i}a`] = pass ? 0 : out1 * (volley ? 0.4 : 0.1) * sin(PI * k); // a volley comes round from the side
      if (!soft) {
        q[`l${j}h`] = 0.1; q[`l${j}k`] = -0.42; q[`l${j}f`] = 0.32; q[`l${j}t`] = 0; q[`l${j}a`] = -out1 * 0.05;
        const twist = out1 * sin(PI * min(1, k * 1.15)) * (pass ? 0.18 : 0.4);
        q.py = twist * 0.7; q.sy = -twist * 0.4; q.cy = -twist * 0.9;
        const back = volley ? 0.34 : kind === 'lob' || kind === 'clear' || kind === 'punt' ? 0.24 : pass ? -0.02 : -0.1;
        q.sz = back * 0.6; q.cz = back * 0.5;
        const swing = sin(PI * min(1, k * 1.1));
        q[`a${j}o`] = 0.55 + 0.4 * swing; q[`a${j}s`] = 0.2 + 0.7 * swing; q[`a${j}e`] = 0.45;
        q[`a${i}o`] = 0.45; q[`a${i}s`] = -0.2 - 0.6 * swing; q[`a${i}e`] = 0.5;
      } else support = 0;
    }
    const amount = w * (kind === 'touch' ? 0.7 : 1);
    const other = legKeys[j];
    mix(out, q, amount, KEYS.filter((key) => !other.includes(key)));
    // Keep some of the run in the standing leg.
    mix(out, q, kind === 'tackle' ? amount : amount * support * (1 - 0.5 * smooth(3, 7, v)), other);
  }

  dive(w, down) {
    if (w < 0.002) return;
    const s = this.diveSide, top = s > 0 ? 0 : 1, low = 1 - top;
    const q = {
      bx: 0, by: lerp(DIVE_BASE, 0.05, down), brx: s * lerp(this.lean, 1.42, down), // as in Player.stretch, which the ball hits
      brz: 0, px: 0, py: 0, pz: 0,
      sx: s * lerp(-0.05, 0.03, down), cx: s * lerp(-0.04, 0.05, down), sy: 0, cy: 0, sz: 0.05, cz: 0.05,
    };
    q[`l${top}h`] = 0.75; q[`l${top}k`] = -1.15; q[`l${top}f`] = -0.5; q[`l${top}a`] = 0; q[`l${top}w`] = 0; q[`l${top}t`] = 0;
    q[`l${low}h`] = -0.1; q[`l${low}k`] = -0.3; q[`l${low}f`] = -0.7; q[`l${low}a`] = 0; q[`l${low}w`] = 0; q[`l${low}t`] = 0;
    for (const i of [0, 1]) { q[`a${i}o`] = 0.1; q[`a${i}w`] = 0; q[`a${i}s`] = lerp(2.95, 2.2, down); q[`a${i}e`] = lerp(0.12, 0.7, down); }
    mix(this.pose, q, w);
  }
}
