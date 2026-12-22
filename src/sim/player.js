import { V3, clamp, angleDiff, dirFromYaw } from './vec.js';
import { G, JOG_SPEED, SPRINT_SPEED, DRIBBLE_FACTOR, RUN_X, RUN_Z } from './constants.js';

export const ROLE = { GK: 'GK', DEF: 'DEF', MID: 'MID', FWD: 'FWD' };

/** Strides (left + right) per second at a running speed; drives the leg animation. */
export function strideRate(v) {
  const at = [[0, 0.8], [1.5, 0.95], [4, 1.4], [7, 1.75], [9.5, 2.15]];
  let i = 1;
  while (i < at.length - 1 && v > at[i][0]) i++;
  const [a, fa] = at[i - 1], [b, fb] = at[i];
  return fa + (fb - fa) * Math.min(1, (v - a) / (b - a));
}

/** How much energy someone has when fresh: 1 for an average stamina of 0.8. */
export const fullStamina = (attrs) => clamp(1 + 1.5 * (attrs.stamina - 0.8), 0.5, 1.3);

export class Player {
  constructor({ team, index, role, number, home, name, attrs, squad = index, pos = null }) {
    this.team = team; // 0 or 1
    this.index = index;
    this.role = role;
    this.number = number;
    this.name = name;
    this.squad = squad; // who this is in the club's squad list; see squad.js
    this.natural = pos;
    this.yellow = 0; this.goals = 0;
    this.fit = 1; // legs left: drains over the match and caps stamina
    this.tire = 0; // fitness lost per second at a run
    this.home = home; // formation slot {x, z} in "own goal at -x" metres
    this.attrs = Object.assign({ pace: 0.8, shot: 0.75, pass: 0.75, dribble: 0.75, defend: 0.7, stamina: 0.8, keeper: 0.3 }, attrs);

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
    this.touchCd = 0; // time until the dribbler's next touch (animation and sound)
    this.stun = 0; // after a failed tackle / being tackled
    this.slide = 0; // remaining slide-tackle time
    this.tackleCd = 0;
    this.kickAnim = 0; // 0..1 kick animation progress (renderer)
    this.kickSide = 1;
    this.kickKind = 'shot'; // what the leg is doing (renderer)
    this.jumpV = 0;
    this.dive = 0; // goalkeeper dive timer
    this.diveDir = new V3();
    this.holding = false; // goalkeeper has the ball in hands
    this.celebrate = 0;
    this.animPhase = Math.random() * 10;
    // AI scratch state
    this.ai = { target: new V3(), run: 0, decide: 0 };
  }

  get maxStamina() { return fullStamina(this.attrs); }
  /** Energy left, 0..1 of a full bar. */
  get breath() { return this.stamina / this.maxStamina; }

  get facing() { return dirFromYaw(this.yaw); }
  get onGround() { return this.pos.y <= 0.0001; }

  maxSpeed(hasBall) {
    const i = this.input;
    let s = i.sprint && this.breath > 0.05 ? SPRINT_SPEED * (0.85 + 0.2 * this.attrs.pace) : JOG_SPEED;
    if (i.closeControl) s = 3.4;
    if (hasBall) s *= DRIBBLE_FACTOR;
    // Tired players are slower
    s *= 0.82 + 0.18 * Math.min(1, this.breath * 1.6);
    return s;
  }

  step(dt, hasBall) {
    this.noTouch = Math.max(0, this.noTouch - dt);
    this.tackleCd = Math.max(0, this.tackleCd - dt);
    this.kickAnim = Math.max(0, this.kickAnim - dt * 3.2);
    this.celebrate = Math.max(0, this.celebrate - dt);

    const v = this.vel;
    if (this.slide > 0) {
      this.slide -= dt;
      const sp = v.lenXZ();
      const dec = Math.min(sp, 7 * dt);
      if (sp > 0) { v.x -= (v.x / sp) * dec; v.z -= (v.z / sp) * dec; }
    } else if (this.dive > 0) {
      this.dive -= dt;
      v.x = this.diveDir.x; v.z = this.diveDir.z;
      this.diveDir.scale(1 - 2.2 * dt);
      if (this.dive <= 0) this.stun = 0.4;
    } else if (this.stun > 0) {
      this.stun -= dt;
      v.scale(1 - 6 * dt);
    } else {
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
    // Sprinting costs everyone the same. The stamina stat is how much you have and how fast it comes back.
    if (this.input.sprint && sp > JOG_SPEED * 0.9) this.stamina -= dt * 0.026;
    else this.stamina += dt * (sp < 2 ? 0.05 : 0.025) * Math.max(0.3, 1 + 2.5 * (this.attrs.stamina - 0.8));
    this.fit = Math.max(0.4, this.fit - (dt * this.tire * sp) / 7);
    this.stamina = clamp(this.stamina, 0, this.fit * this.maxStamina);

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
