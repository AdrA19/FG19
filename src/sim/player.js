import { V3, clamp, angleDiff, dirFromYaw } from './vec.js';
import { G, JOG_SPEED, SPRINT_SPEED, DRIBBLE_FACTOR, RUN_X, RUN_Z } from './constants.js';

export const ROLE = { GK: 'GK', DEF: 'DEF', MID: 'MID', FWD: 'FWD' };

const STRIDES = [[0, 0.8], [1.5, 0.95], [4, 1.4], [7, 1.75], [9.5, 2.15]]; // speed, strides
/** Strides (left + right) per second at a running speed; drives the leg animation. */
export function strideRate(v) {
  const at = STRIDES;
  let i = 1;
  while (i < at.length - 1 && v > at[i][0]) i++;
  const [a, fa] = at[i - 1], [b, fb] = at[i];
  return fa + (fb - fa) * Math.min(1, (v - a) / (b - a));
}

// Energy it takes: a second of sprinting, a tackle on the feet, a slide. It is
// a defender's job to tackle, and hardest for the front three, who are made to sprint.
const COST = { sprint: 0.026, tackle: 0.03, slide: 0.09 };
const EFFORT = { sprint: { GK: 1, DEF: 1, MID: 0.9, FWD: 0.8 }, tackle: { GK: 1, DEF: 0.75, MID: 1, FWD: 1.1 } };
/** Out of energy: how much of what their legs have left has to be back before they sprint again with Shift still down. */
const DRY = 0.05, REST = 0.1;
const REFRESH = 1.5; // energy comes back this many times as fast as a sprint takes it
/** How much energy someone has when fresh: 1 for an average stamina of 0.8. */
export const fullStamina = (attrs) => clamp(1 + 1.5 * (attrs.stamina - 0.8), 0.5, 1.3);

/** Keepers' dives: how long, and how high the feet come off the ground. */
/** Sent the wrong way by a dodge: how long until they are back up, and until they hit the grass. */
export const TRIP_TIME = 1.7, TRIP_FALL = 0.32;
export const DIVE_TIME = 0.85, DIVE_BASE = 0.3;
/** Skill moves, by number: how long a step-over (1), a roulette (2), a rainbow flick (3, until the ball is down again) and a drag-back (4) take. */
export const SKILL_TIME = [0, 0.45, 0.6, 1.45, 0.5];

// Keepers' legs from hip to ankle: forward, up, to the side. Standing ready, and in a dive the upper leg and the lower one.
const SET_LEG = [[0, 0.77, 0.092], [0.2, 0.42, 0.17], [0, 0.07, 0.24]];
const DIVE_LEGS = [[[0, 0.89, 0.092], [0.3, 0.57, 0.092], [0.14, 0.19, 0.092]], [[0, 0.89, 0.092], [-0.04, 0.45, 0.092], [-0.2, 0.07, 0.092]]];
const FEET = new V3(), GLOVES = new V3();

export class Player {
  constructor({ team, index, role, number, home, name, attrs, squad = index, pos = null }) {
    this.team = team; // 0 or 1
    this.index = index;
    this.role = role;
    this.number = number;
    this.name = name;
    this.squad = squad; // who this is in the club's squad list; see squad.js
    this.natural = pos;
    this.yellow = 0; this.warned = false; this.goals = 0;
    this.fit = 1; // legs left: drains over the match; for changes, injuries and the next match of a career
    this.hurt = null; this.hurtFor = 0; this.halved = false; // 'knock' (for so many seconds) or 'injury'; see injuries.js
    this.tire = 0; // fitness lost per second at a run
    this.pant = 1; // how hard sprinting is: more in the cage
    this.home = home; // formation slot {x, z} in "own goal at -x" metres
    this.attrs = Object.assign({ pace: 0.8, shot: 0.75, pass: 0.75, curl: 0.75, dribble: 0.75, control: 0.75, defend: 0.7, stamina: 0.8, keeper: 0.3 }, attrs);

    this.pos = new V3();
    this.from = new V3(); // where they were a step ago
    this.vel = new V3();
    this.yaw = 0; // facing direction
    this.stamina = this.maxStamina;

    // Intent, written by the AI or by the human controller each tick.
    this.input = {
      move: new V3(), // desired XZ direction, magnitude 0..1
      sprint: false,
      closeControl: false,
      pressing: false, // holding Pressure: straight back up after a slide
      faceYaw: null, // explicit facing (FPS look); null = face movement
    };

    this.isHuman = false;
    this.watch = true; // eyes on the ball (renderer); false: looks ahead and only glances at it
    this.noTouch = 0; // seconds before this player may touch the ball again
    this.turned = 0; // how much they have just turned with the ball (radians, soon forgotten)
    this.touchCd = 0; // time until the dribbler's next touch (animation and sound)
    this.captain = false; this.lift = 1; // lift: how much sooner energy comes back, near the captain
    this.winded = false; // no energy left to sprint
    this.stun = 0; // after a failed tackle / being tackled
    this.trip = 0; // legs tied in knots by a dodge: seconds left
    this.turning = 0; // the same, in this step alone
    this.swerve = new V3(); // which way they were going a moment ago, with the ball
    this.slide = 0; // remaining slide-tackle time
    this.tackleCd = 0;
    this.kickAnim = 0; // 0..1 kick animation progress (renderer)
    this.kickSide = 1;
    this.kickKind = 'shot'; // what the leg is doing (renderer)
    this.skill = 0; this.skillKind = 0; // a skill move: seconds left (minus: to the left), and which
    this.jumpV = 0;
    this.dive = 0; // goalkeeper dive timer
    this.diveDir = new V3(); // x, z: how fast; y: how far over they lean once stretched out (radians from upright)
    this.holding = false; // goalkeeper has the ball in hands
    this.celebrate = 0; this.cheer = 0; // seconds of it left, and which (celebrate.js)
    this.animPhase = Math.random() * 10;
    // AI scratch state
    this.ai = { target: new V3(), run: 0, decide: 0 };
  }

  get maxStamina() { return fullStamina(this.attrs); }
  /** Energy left, 0..1 of a full bar. */
  get breath() { return this.stamina / this.maxStamina; }

  get facing() { return dirFromYaw(this.yaw); }
  /** How long they need to be back up after a tackle, theirs or yours: a good defender (95) two thirds of the usual time, a poor one (65) a bit longer. */
  get getUp() { return clamp(2.12 - 1.52 * this.attrs.defend, 0.6, 1.4); }
  get onGround() { return this.pos.y <= 0.0001; }

  maxSpeed(hasBall) {
    const i = this.input;
    const skill = this.isHuman && this.skill !== 0 ? this.skillKind : 0; // yours cost a little speed
    let s = i.sprint && !this.winded && skill !== 4 ? SPRINT_SPEED * (0.85 + 0.2 * this.attrs.pace) : JOG_SPEED;
    if (i.closeControl) s = 3.4;
    if (hasBall) s *= DRIBBLE_FACTOR;
    if (skill === 1 || skill === 2) s *= skill === 1 ? 0.95 : 0.85;
    // Tired players are slower
    s *= 0.82 + 0.18 * Math.min(1, this.breath * 1.6);
    if (this.hurt) s *= this.hurt === 'injury' ? 0.7 : 0.85;
    return s;
  }

  /** Hurt, they are half as good at everything; fit again, all of it is back. The energy bar stays where it was. */
  halve(on) {
    if (!!this.halved === on) return;
    const left = this.breath, k = on ? 0.5 : 2;
    this.halved = on;
    this.attrs = Object.fromEntries(Object.entries(this.attrs).map(([key, v]) => [key, v * k]));
    this.stamina = left * this.maxStamina;
  }

  /** Spend energy: 'sprint' (for so many seconds), 'tackle' or 'slide'. */
  spend(what, times = 1) {
    this.stamina = Math.max(0, this.stamina - COST[what] * times * (EFFORT[what] || EFFORT.tackle)[this.role]);
  }

  step(dt, hasBall) {
    this.noTouch = Math.max(0, this.noTouch - dt);
    this.tackleCd = Math.max(0, this.tackleCd - dt);
    this.kickAnim = Math.max(0, this.kickAnim - dt * 3.2);
    this.celebrate = Math.max(0, this.celebrate - dt);
    this.trip = this.stun > 0 ? Math.max(0, this.trip - dt) : 0;
    if (this.skill !== 0) this.skill = this.stun > 0 || this.slide > 0 || Math.abs(this.skill) <= dt ? 0 : this.skill - Math.sign(this.skill) * dt;
    if (this.hurt && (this.hurtFor -= dt) <= 0 && this.hurt === 'knock') { this.hurt = null; this.halve(false); } // run off

    // Out of energy they jog until a good part of it is back, then run on by themselves: Shift can stay down.
    if (this.breath <= DRY) this.winded = true; else if (this.breath > DRY + REST * this.fit * this.pant ** 0.7 || !this.input.sprint) this.winded = false;

    const v = this.vel;
    if (this.slide > 0) {
      this.slide -= dt;
      const sp = v.lenXZ();
      const dec = Math.min(sp, 7 * dt);
      if (sp > 0) { v.x -= (v.x / sp) * dec; v.z -= (v.z / sp) * dec; }
    } else if (this.dive > 0) {
      this.dive -= dt;
      v.x = this.diveDir.x; v.z = this.diveDir.z;
      this.diveDir.x *= 1 - 2.2 * dt; this.diveDir.z *= 1 - 2.2 * dt;
      if (this.dive <= 0) this.stun = 0.4;
    } else if (this.stun > 0) {
      this.stun -= dt;
      v.scale(1 - 6 * dt);
    } else {
      this.diveDir.y = 0; // back on their feet
      const m = this.input.move;
      const ml = Math.min(1, m.lenXZ());
      const max = this.maxSpeed(hasBall);
      const tx = ml > 0.01 ? (m.x / m.lenXZ()) * ml * max : 0;
      const tz = ml > 0.01 ? (m.z / m.lenXZ()) * ml * max : 0;
      const want = Math.hypot(tx, tz), sp = v.lenXZ();
      // Studs grip: quick off the mark, slower to reach top speed, and hard
      // braking and cutting, so nobody drifts wide or glides to a stop.
      // The player you control answers faster still.
      const accel = ((this.isHuman ? 26 : 19) + 3 * this.attrs.pace) * (1 - 0.5 * Math.min(1, sp / SPRINT_SPEED)) * dt;
      const grip = (this.isHuman ? 45 : 30) * dt;
      const ux = want > 0 ? tx / want : 0, uz = want > 0 ? tz / want : 0;
      const along = v.x * ux + v.z * uz; // speed we already have the right way
      const sx = v.x - ux * along, sz = v.z - uz * along, side = Math.hypot(sx, sz);
      const keep = side > grip ? 1 - grip / side : 0;
      const next = along + clamp(want - along, -grip, along < 0 ? grip : accel);
      v.x = ux * next + sx * keep; v.z = uz * next + sz * keep;

      // Facing
      let targetYaw = null;
      if (this.input.faceYaw !== null) targetYaw = this.input.faceYaw;
      else if (ml > 0.1) targetYaw = Math.atan2(m.z, m.x);
      if (targetYaw !== null) {
        if (this.isHuman && this.input.faceYaw !== null) this.yaw = targetYaw;
        else {
          const sp = v.lenXZ();
          const rate = (sp > 6 ? 5 : 11) * dt;
          const d = angleDiff(this.yaw, targetYaw);
          this.yaw += clamp(d, -rate, rate);
        }
      }
    }

    // Stamina
    const sp = v.lenXZ();
    // What it costs goes by position, and it comes back faster than it goes. The stamina stat is how much you have.
    const drain = COST.sprint * EFFORT.sprint[this.role] * this.pant;
    if (this.input.sprint && !this.winded && sp > JOG_SPEED * 0.9) this.stamina -= dt * drain;
    else this.stamina += dt * drain * REFRESH * this.lift;
    this.fit = Math.max(0.4, this.fit - (dt * this.tire * sp) / 7);
    this.stamina = clamp(this.stamina, 0, this.maxStamina); // all of it comes back

    // Jump
    if (this.pos.y > 0 || this.jumpV > 0) {
      this.jumpV -= G * dt;
      this.pos.y += this.jumpV * dt;
      if (this.pos.y <= 0) { this.pos.y = 0; this.jumpV = 0; }
    }

    this.pos.x += v.x * dt;
    this.pos.z += v.z * dt;
    // Keep players around the pitch
    this.pos.x = clamp(this.pos.x, -RUN_X, RUN_X);
    this.pos.z = clamp(this.pos.z, -RUN_Z, RUN_Z);

    this.animPhase += dt * Math.PI * 2 * strideRate(sp);
  }

  /**
   * Where a keeper's body is while diving, or still on the ground after it: a
   * line from the feet to the gloves. This is what the ball hits, and what the
   * renderer draws. Null when standing.
   */
  stretch(feet, gloves) {
    const down = this.dive <= 0;
    if (this.role !== ROLE.GK || (down && !(this.stun > 0 && this.diveDir.y > 0))) return null;
    const k = down ? 1 : 1 - Math.exp(-16 * (DIVE_TIME - this.dive)); // as fast as the animation gets there
    const lean = down ? 1.42 : k * this.diveDir.y, long = 1.75 + 0.35 * k, low = down ? 0.05 : DIVE_BASE * k;
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), side = this.diveSide * long * Math.sin(lean);
    feet.set(this.pos.x, this.pos.y + low, this.pos.z);
    gloves.set(this.pos.x - s * side, this.pos.y + low + long * Math.cos(lean), this.pos.z + c * side);
    return gloves;
  }
  /**
   * A keeper's legs, each [hip, knee, ankle], as drawn in the ready stance and
   * in a dive; null when running (see `lying` and the plain body for the rest).
   */
  legs(out) {
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), flat = this.stretch(FEET, GLOVES);
    if (this.role !== ROLE.GK || this.slide > 0 || (!flat && (this.vel.lenXZ() > 3 || this.stun > 0))) return null;
    const down = this.dive <= 0, k = !flat ? 0 : down ? 1 : 1 - Math.exp(-16 * (DIVE_TIME - this.dive));
    const lean = !flat ? 0 : (down ? 1.42 : k * this.diveDir.y) * this.diveSide, base = flat ? FEET.y : this.pos.y;
    for (const i of [0, 1]) {
      const side = i ? 1 : -1, pose = i === (this.diveSide > 0 ? 0 : 1) ? DIVE_LEGS[0] : DIVE_LEGS[1];
      for (let j = 0; j < 3; j++) { // forward, up along the body, out to the side
        const [f, u, o] = SET_LEG[j].map((v, n) => v + (pose[j][n] - v) * k), across = Math.cos(lean) * o * side + Math.sin(lean) * u;
        out[i][j].set(this.pos.x + c * f - s * across, base + Math.cos(lean) * u - Math.sin(lean) * o * side, this.pos.z + s * f + c * across);
      }
    }
    return out;
  }
  /** The line through anyone who is not upright, feet to head: diving, sliding or on the ground. As drawn, see render/animate.js. */
  lying(feet, head) {
    if (this.stretch(feet, head)) return head;
    const sliding = this.slide > 0;
    const sat = this.trip > 0;
    if (!sliding && ((sat ? this.trip > TRIP_TIME - TRIP_FALL : this.stun <= 0.6) || (this.role === ROLE.GK && !sat))) return null;
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw), [f, fy, h, hy] = sliding ? [0.75, 0.14, -0.88, 0.62] : sat ? [0.7, 0.12, -0.5, 1] : [-0.45, 0.1, 1.27, 0.28];
    feet.set(this.pos.x + c * f, this.pos.y + fy, this.pos.z + s * f);
    head.set(this.pos.x + c * h, this.pos.y + hy, this.pos.z + s * h);
    return head;
  }
  /** 1: over to their right (+90 degrees of yaw), -1: to their left. */
  get diveSide() { return Math.sign(this.diveDir.z * Math.cos(this.yaw) - this.diveDir.x * Math.sin(this.yaw)) || 1; }

  /** Leap: `x`, `z` is the speed over the ground, `lean` how flat. */
  startDive(x, z, lean, up) {
    this.diveDir.set(x, lean, z);
    this.dive = DIVE_TIME; this.jumpV = up;
    this.input.move.set(0, 0, 0);
  }

  jump() {
    if (this.onGround && this.stun <= 0 && this.slide <= 0) this.jumpV = 4.2;
  }

  startSlide() {
    if (this.slide > 0 || this.stun > 0 || !this.onGround) return false;
    const f = this.facing;
    const sp = Math.max(this.vel.lenXZ(), 5) + 2.5;
    this.vel.set(f.x * sp, 0, f.z * sp);
    this.slide = 0.75;
    this.tackleCd = 1.4;
    return true;
  }
}
