import { V3, clamp, dirFromYaw } from './sim/vec.js';
import { HALF_L, HALF_W, HEAD_H, GOAL_W } from './sim/constants.js';
import { ROLE } from './sim/player.js';

const CHARGE_TIME = 0.95; // seconds to full power
const BUFFER_TIME = 0.4; // a kick released just before the ball arrives still happens

/**
 * Turns keyboard/mouse into intents for the human-controlled player.
 * First-person: mouse look drives facing and the aim point (where the
 * crosshair meets the goal plane / the ground). Broadcast: camera-relative
 * movement, auto-aim.
 */
export class HumanController {
  constructor(match, input, settings) {
    this.m = match;
    this.input = input;
    this.settings = settings;
    this.yaw = 0;
    this.pitch = -0.08;
    this.charge = null; // { action, t }
    this.buffered = null; // { action, power, curl, until }
    this.lastHuman = null;
    this.aimPoint = new V3();
    this.aimValid = false;
    this.passCandidate = null;
    this.switchTime = -10;
  }

  get power() { return this.charge ? clamp(this.charge.t / CHARGE_TIME, 0, 1) : 0; }

  // Camera look ray in first person.
  eye(out = new V3()) {
    const h = this.m.human;
    const f = dirFromYaw(this.yaw);
    return out.set(h.pos.x + f.x * 0.12, h.pos.y + HEAD_H - 0.06, h.pos.z + f.z * 0.12);
  }
  lookDir(out = new V3()) {
    const cp = Math.cos(this.pitch);
    return out.set(Math.cos(this.yaw) * cp, Math.sin(this.pitch), Math.sin(this.yaw) * cp);
  }

  // Where the crosshair points: the attacking goal plane if facing it,
  // otherwise the ground, otherwise a far point along the look ray.
  computeAim(fps) {
    const h = this.m.human;
    const gx = this.m.attackGoalX(h.team);
    if (!fps) {
      const mv = h.input.move;
      this.aimPoint.set(gx, 0.35 + (this.buffered ? this.buffered.power : this.power) * 1.5, 0);
      this.aimPoint.z = clamp(mv.z * 3.2 + (Math.abs(h.pos.z) < 3 ? 0 : -Math.sign(h.pos.z) * 1.5), -GOAL_W / 2 + 0.35, GOAL_W / 2 - 0.35);
      this.aimValid = true;
      return this.aimPoint;
    }
    const o = this.eye();
    const d = this.lookDir();
    this.aimValid = true;
    if (d.x * Math.sign(gx) > 0.05) {
      const t = (gx - o.x) / d.x;
      const y = o.y + d.y * t;
      const z = o.z + d.z * t;
      if (t < 75 && y > 0 && Math.abs(z) < 25) return this.aimPoint.set(gx, Math.min(y, 6), z);
    }
    if (d.y < -0.02) {
      const t = -o.y / d.y;
      if (t < 70) return this.aimPoint.set(o.x + d.x * t, 0, o.z + d.z * t);
    }
    this.aimValid = false;
    return this.aimPoint.set(o.x + d.x * 40, Math.max(0, o.y + d.y * 40), o.z + d.z * 40);
  }

  update(dt, fps) {
    const m = this.m;
    const inp = this.input;
    const h = m.human;
    if (!h) return;

    // On switching player, look toward the ball.
    if (h !== this.lastHuman) {
      this.lastHuman = h;
      this.switchTime = performance.now() / 1000;
      if (fps) {
        this.yaw = Math.atan2(m.ball.pos.z - h.pos.z, m.ball.pos.x - h.pos.x);
        this.pitch = -0.12;
      }
      this.charge = null;
    }

    if (fps) {
      const s = this.settings.sensitivity * 0.0022;
      this.yaw += inp.mouse.dx * s;
      this.pitch -= inp.mouse.dy * s * (this.settings.invertY ? -1 : 1);
      this.pitch = clamp(this.pitch, -1.35, 1.2);
      // Arrow keys can also look around.
      if (inp.down('ArrowLeft')) this.yaw -= dt * 2.4;
      if (inp.down('ArrowRight')) this.yaw += dt * 2.4;
      if (inp.down('ArrowUp')) this.pitch = Math.min(1.2, this.pitch + dt * 1.5);
      if (inp.down('ArrowDown')) this.pitch = Math.max(-1.35, this.pitch - dt * 1.5);
    }

    // Movement
    const fwdKey = (inp.down('KeyW') ? 1 : 0) - (inp.down('KeyS') ? 1 : 0);
    const rightKey = (inp.down('KeyD') ? 1 : 0) - (inp.down('KeyA') ? 1 : 0);
    const mv = h.input.move;
    if (fps) {
      const f = dirFromYaw(this.yaw);
      // right of facing (+90deg yaw)
      mv.set(f.x * fwdKey - f.z * rightKey, 0, f.z * fwdKey + f.x * rightKey);
      // Backpedalling and strafing are slower than running forward.
      const scale = fwdKey > 0 ? 1 : 0.7;
      const l = mv.lenXZ();
      if (l > 0) mv.scale(scale / l);
      h.input.faceYaw = this.yaw;
    } else {
      // Broadcast camera looks toward -z: screen up = -z, screen right = +x
      const up = (inp.down('KeyW') || inp.down('ArrowUp') ? 1 : 0) - (inp.down('KeyS') || inp.down('ArrowDown') ? 1 : 0);
      const rt = (inp.down('KeyD') || inp.down('ArrowRight') ? 1 : 0) - (inp.down('KeyA') || inp.down('ArrowLeft') ? 1 : 0);
      mv.set(rt, 0, -up);
      const l = mv.lenXZ();
      if (l > 0) mv.scale(1 / l);
      h.input.faceYaw = null;
      this.yaw = h.yaw;
    }
    h.input.sprint = inp.down('ShiftLeft') || inp.down('ShiftRight');
    h.input.closeControl = inp.down('KeyX');

    const playing = m.state === 'play' || (m.state === 'restart' && m.restart && m.restart.taker === h);
    if (!playing) { this.charge = null; this.buffered = null; this.passCandidate = null; return; }

    // Context actions
    if (inp.hit('Space')) h.jump();
    if (inp.hit('Tab') || inp.hit('KeyZ')) m.switchToBest();
    if (inp.hit('KeyR')) m.requestPass(h);
    if (inp.hit('KeyF')) this.defend(h, true);

    // Kicks: hold to charge, release to strike.
    const curl = (inp.down('KeyE') ? 1 : 0) - (inp.down('KeyQ') ? 1 : 0);
    const starts = [
      ['shot', inp.btnHit(0) || inp.hit('KeyJ')],
      ['pass', inp.btnHit(2) || inp.hit('KeyK')],
      ['lob', inp.btnHit(1) || inp.hit('KeyC') || inp.hit('KeyL')],
    ];
    for (const [action, hit] of starts) {
      if (!hit) continue;
      // Without the ball, a click near the carrier is a tackle.
      if (action === 'shot' && this.defend(h, false)) continue;
      this.charge = { action, t: 0 };
    }
    if (this.charge) {
      this.charge.t += dt;
      const held = { shot: inp.btn(0) || inp.down('KeyJ'), pass: inp.btn(2) || inp.down('KeyK'), lob: inp.btn(1) || inp.down('KeyC') || inp.down('KeyL') }[this.charge.action];
      if (!held) {
        this.buffered = { action: this.charge.action, power: this.power, curl, until: m.time + BUFFER_TIME };
        this.charge = null;
      }
    }
    const aim = this.computeAim(fps);

    // Pass candidate for the HUD highlight
    const dir = fps ? dirFromYaw(this.yaw) : (mv.lenXZ() > 0.1 ? mv.clone().normalizeXZ() : dirFromYaw(h.yaw));
    const wantLob = this.charge?.action === 'lob';
    this.passCandidate = (m.ball.owner === h || this.charge) ? m.findPassTarget(h, dir, wantLob ? 0.55 : 0.45) : null;

    if (this.buffered) {
      if (m.time > this.buffered.until) { this.buffered = null; return; }
      const b = this.buffered;
      let spec;
      if (b.action === 'shot') {
        spec = { kind: 'shot', power: b.power, target: aim.clone(), curl: b.curl };
        // Aiming at the ground near your feet = a driven ball along the floor.
        if (aim.y === 0) spec.target.y = 0.1;
      } else if (b.action === 'pass') {
        const r = this.passCandidate;
        if (r) spec = { kind: 'pass', power: b.power, target: r.pos.clone(), receiver: r, curl: b.curl };
        else spec = { kind: 'pass', power: b.power, target: h.pos.clone().addScaled(dir, 20), curl: b.curl };
      } else {
        const r = this.passCandidate;
        if (r) spec = { kind: 'lob', power: b.power, target: r.pos.clone(), receiver: r, curl: b.curl };
        else {
          const t = fps && aim.y === 0 && this.aimValid ? aim.clone() : h.pos.clone().addScaled(dir, 12 + 38 * b.power);
          spec = { kind: 'lob', power: b.power, target: t, curl: b.curl };
        }
      }
      if (m.kick(h, spec)) this.buffered = null;
    }
  }

  // Tackle if an opponent has the ball close by. Returns true if attempted.
  defend(h, force) {
    const m = this.m;
    const o = m.ball.owner;
    if (o && o.team !== h.team && o.pos.distXZ(h.pos) < 2.0) {
      if (h.input.sprint && h.vel.lenXZ() > 5 && force) m.slideTackle(h);
      else m.tackle(h);
      return true;
    }
    if (force) {
      if (h.input.sprint && h.vel.lenXZ() > 5) m.slideTackle(h);
      else if (!o && m.ball.pos.distXZ(h.pos) < 1.5) m.tackle(h);
      return true;
    }
    return false;
  }
}
