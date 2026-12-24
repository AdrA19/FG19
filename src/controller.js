import { V3, clamp, dirFromYaw, angleDiff } from './sim/vec.js';
import { HEAD_H, GOAL_W, GOAL_H, HALF_L, HALF_W, PEN_SPOT } from './sim/constants.js';

const CHARGE_TIME = 0.55; // seconds to full power
const BUFFER_TIME = 0.8; // a kick released just before the ball arrives still happens
const TACKLE_RANGE = 1.45;
const NEAR_MISS = 2.5; // metres past a post or over the bar that still count as aiming at the goal

// Three action buttons whose meaning follows the situation.
const SLOTS = [
  { btn: 0, keys: ['KeyJ', 'Act0'] },
  { btn: 2, keys: ['KeyK', 'Act1'] },
  { btn: 1, keys: ['KeyC', 'KeyL', 'Act2'] },
];
export const ACTIONS = {
  attack: ['shot', 'pass', 'lob'],
  support: ['shot', 'switch', 'lob'],
  defend: ['press', 'slide', 'switch'],
  goal: ['dive', 'lets', null], // a penalty against you
};
// Playing one player only, you can't switch to whoever has it: call for it instead.
const SOLO_SUPPORT = ['shot', 'call', 'lob'];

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
    this.charge = null; // { action, slot, t }
    this.path = []; // where the kick being charged would go
    this.press = null; // { slot, near } while Pressure is held
    this.wish = 0; // until when a skill move is still wanted
    this.held = null; // the slot Pressure was started with, until it is let go
    this.context = 'attack';
    this.buffered = null; // { action, power, curl, until }
    this.lastHuman = null;
    this.running = false; // sprinting, if one press of Shift is enough: see settings.sprint
    this.astray = 0; // locked on the ball: how much you look somewhere else, 0 to 1
    this.cursor = null; // broadcast view: the spot on the pitch (or goal) under the mouse
    this.aimPoint = new V3();
    this.aimValid = false;
    this.passCandidate = null;
  }

  get power() { return this.charge ? clamp(this.charge.t / CHARGE_TIME, 0, 1) : 0; }

  slotHit(i) { const s = SLOTS[i]; return this.input.btnHit(s.btn) || s.keys.some((k) => this.input.hit(k)); }
  slotDown(i) { const s = SLOTS[i]; return this.input.btn(s.btn) || s.keys.some((k) => this.input.down(k)); }

  /** What the three buttons do right now. */
  get actions() { return this.context === 'support' && this.m.opts.playerLock ? SOLO_SUPPORT : ACTIONS[this.context]; }

  /** You are the keeper, for a penalty: from when it is put down until it is over. */
  inGoal(h) {
    const { state, restart: r, lastKick: k, time } = this.m;
    if (this.m.keeping) return h.role === 'GK'; // practice: all the time
    return h.role === 'GK' && (state === 'restart' ? r?.type === 'penalty' && r.team !== h.team : state === 'play' && k.set === 'penalty' && k.player?.team !== h.team && time - k.time < 1.1);
  }
  /**
   * In goal, where you would dive: the spot you look at, as if the goal stood in
   * front of you; in broadcast view the one you point at. The side you step or
   * push the stick to goes first: right is `way`, 1 or -1 along the line.
   */
  ownGoal(h, fps, way = 0) {
    const at = this.lookedAt(h, fps);
    if (way && (at.z - h.pos.z) * way < 0.5) at.z = way * (GOAL_W / 2 - 0.5); // you go there, but look or point somewhere else
    return at;
  }
  lookedAt(h, fps) {
    const { stick, touch } = this.input, gx = -this.m.attackGoalX(h.team), at = this.aimPoint.set(gx, 0.8, h.pos.z), push = h.input.move.z;
    this.aimValid = false; // nothing to mark on the pitch
    if (touch && Math.abs(push) > 0.3) return at.set(gx, fps && stick.y > 0.5 ? 1.9 : 0.6, Math.sign(push) * (GOAL_W / 2 - 0.5));
    if (!fps) return this.cursor ? at.set(gx, this.cursor.y || 0.4, this.cursor.z) : at;
    const o = this.eye(), d = this.lookDir(), out = -d.x * Math.sign(gx), t = out > 0.1 ? (PEN_SPOT * 0.7) / out : 99;
    const ball = this.m.keeping?.at, side = ball ? ((ball.z - o.z) / Math.max(1, Math.abs(ball.x - o.x))) * out * t : 0; // a kick from the side: looking at the ball is no side yet
    return at.set(gx, clamp(o.y + d.y * t, 0.2, GOAL_H), clamp(o.z + d.z * t - side, -GOAL_W / 2, GOAL_W / 2));
  }

  /** 'attack' (the ball is yours to play), 'support' (a teammate's), 'defend' (theirs, or up in the air) or 'goal'. */
  readContext(h) {
    const m = this.m, b = m.ball, o = b.owner;
    if (this.inGoal(h)) return 'goal';
    if (['restart', 'dead'].includes(m.state) && m.restart) { // dead: the ball is still being put down
      if (m.restart.taker === h) return 'attack';
      return (m.restart.taker?.team ?? m.restart.team) === h.team ? 'support' : 'defend';
    }
    if (o) return o === h ? 'attack' : o.team === h.team ? 'support' : 'defend';
    if (m.canReach(h) || m.flick?.p === h) return 'attack';
    if (m.lastOwnerTeam !== h.team) return 'defend';
    // A ball in the air is nobody's (one that bounces up again too, so it doesn't change with every bounce),
    // but not once it comes down right by you: then you are about to head or volley it.
    if (b.pos.y + b.vel.y ** 2 / 19.6 > 0.75 && h.pos.distXZ(b.pos) > 3.5) return 'defend';
    // Our loose ball: yours if it was played to you or you are closest.
    if (m.passTarget) return m.passTarget === h ? 'attack' : 'support';
    const d = h.pos.distXZ(b.pos);
    return m.teams[h.team].players.some((p) => p !== h && p.pos.distXZ(b.pos) < d) ? 'support' : 'attack';
  }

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
    if (!fps && this.cursor) {
      this.aimValid = true;
      return this.aimPoint.copy(this.cursor);
    }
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

  /** After a switch: see what the new player was already looking at. */
  takeOver() {
    const h = this.m.human;
    if (!h || h === this.lastHuman) return;
    this.lastHuman = h;
    this.yaw = h.yaw;
    this.pitch = -0.08;
    this.charge = this.buffered = null;
    if (this.press) this.press.near = 0; // still held: the new player presses
  }

  /** Locked on to the ball: not while it is yours or you line up a kick, then you need to look where it should go. */
  ballToWatch(h) { return this.context !== 'goal' && !this.hasBall(h) && !this.charge && !this.buffered; }
  /** You have it: at your feet, up in the air off them, or a set piece to take. */
  hasBall(h) {
    const m = this.m;
    return m.ball.owner === h || m.flick?.p === h || m.restart?.taker === h;
  }
  /** `turned`: how far you have just looked around yourself. That always goes first: the ball only draws your eyes back once you stop. */
  watchBall(h, dt, turned) {
    const m = this.m, b = m.ball.pos, e = this.eye(), dx = b.x - e.x, dz = b.z - e.z, d = Math.hypot(dx, dz);
    // On its way to you: once you have looked where to go with it, you keep looking there.
    const coming = !m.ball.owner && (m.passTarget === h || d < 4);
    if (!(coming && this.astray > 0.3)) this.astray *= Math.exp(-3 * dt);
    this.astray = Math.min(1, this.astray + turned / 0.12);
    const k = 1 - Math.exp(-16 * (1 - this.astray) ** 2 * dt);
    if (d > 0.5) this.yaw += angleDiff(this.yaw, Math.atan2(dz, dx)) * k; // right under you it has no side
    this.pitch += (clamp(Math.atan2(b.y - e.y, Math.max(d, 0.5)), -0.5, 1.1) - this.pitch) * k; // not down at your feet, or that is where you look when you get it
  }

  /** -1 left, 1 right: which way a kick would bend. */
  get curl() { const inp = this.input; return clamp((inp.down('KeyE') ? 1 : 0) - (inp.down('KeyQ') ? 1 : 0) + inp.curl, -1, 1); }

  /** Is anything pressed that plays the game? */
  playing(fps) {
    const inp = this.input, keys = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyF', 'Space', ...(fps ? [] : ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'])];
    return !!(inp.stick.x || inp.stick.y) || keys.some((k) => inp.down(k) || inp.hit(k)) || [0, 1, 2].some((i) => this.slotDown(i) || this.slotHit(i));
  }
  /** The computer plays for you while this is on. Start playing yourself and it goes off. True if it is on. */
  autoPlay(h, dt, fps) {
    const m = this.m, playing = this.playing(fps);
    if (!this.auto) this.handsOff = false;
    else if (!playing) this.handsOff = true; // what you still held as it went on doesn't count
    else if (this.handsOff) { this.auto = this.handsOff = false; this.onAuto?.(false); }
    const on = !!this.auto;
    if (on !== !!m.auto) m.setAuto(on);
    if (on) this.along(h, dt, fps);
    return on;
  }
  /** The computer moves this player: you only watch. */
  along(h, dt, fps) {
    this.charge = this.press = this.buffered = this.held = this.passCandidate = null; this.path.length = 0;
    if (!fps) { this.yaw = h.yaw; this.computeAim(false); return; }
    // You look where they look, unless you look around yourself.
    if (!this.follows && !this.input.mouse.dx) { const k = 1 - Math.exp(-7 * dt); this.yaw += angleDiff(this.yaw, h.yaw) * k; this.pitch += (-0.08 - this.pitch) * k; }
    this.computeAim(true);
  }

  update(dt, fps) {
    const m = this.m;
    const inp = this.input;
    const h = m.human;
    // Paused, or the window lost focus: that is not letting go of a kick.
    if (inp.dropped) { inp.dropped = false; this.charge = this.press = this.held = null; }
    if (!h) return;

    this.takeOver();
    this.context = this.readContext(h);

    if (fps && inp.hit('Tab')) this.locked = !this.locked;
    if (inp.hit('KeyG')) { this.auto = !this.auto; this.onAuto?.(this.auto); }
    this.follows = fps && this.locked && this.ballToWatch(h);
    if (fps) {
      const yaw = this.yaw, pitch = this.pitch, s = this.settings.sensitivity * 0.0022 / (this.zoom || 1); // finer when zoomed in
      this.yaw += inp.mouse.dx * s;
      this.pitch -= inp.mouse.dy * s * (this.settings.invertY ? -1 : 1);
      this.pitch = clamp(this.pitch, -1.35, 1.2);
      // Arrow keys can also look around.
      if (inp.down('ArrowLeft')) this.yaw -= dt * 2.4;
      if (inp.down('ArrowRight')) this.yaw += dt * 2.4;
      if (inp.down('ArrowUp')) this.pitch = Math.min(1.2, this.pitch + dt * 1.5);
      if (inp.down('ArrowDown')) this.pitch = Math.max(-1.35, this.pitch - dt * 1.5);
      if (this.follows) this.watchBall(h, dt, Math.abs(this.yaw - yaw) + Math.abs(this.pitch - pitch)); else this.astray = 0;
    }

    if (this.autoPlay(h, dt, fps)) return;
    const goal = this.context === 'goal', right = h.pos.x < 0 ? 1 : -1; // in goal: which way along the line is to your right
    let across = 0;
    if (goal && this.slotHit(1)) this.onLets?.(this.lets = !this.lets);
    if (!!this.lets !== !!m.lets) m.setLets(!!this.lets);
    if (goal && this.lets) { this.along(h, dt, fps); return; }

    // Movement
    const stick = inp.stick;
    const fwdKey = (inp.down('KeyW') ? 1 : 0) - (inp.down('KeyS') ? 1 : 0) + stick.y;
    const rightKey = (inp.down('KeyD') ? 1 : 0) - (inp.down('KeyA') ? 1 : 0) + stick.x;
    const mv = h.input.move;
    if (fps) {
      const f = dirFromYaw(this.yaw);
      // right of facing (+90deg yaw)
      mv.set(f.x * fwdKey - f.z * rightKey, 0, f.z * fwdKey + f.x * rightKey);
      // Backpedalling and strafing are slower than running forward.
      const scale = fwdKey > 0 ? 1 : 0.7;
      const l = mv.lenXZ();
      if (l > 0) mv.scale((scale * Math.min(1, l)) / l);
      h.input.faceYaw = this.yaw;
      across = rightKey;
    } else {
      // Broadcast camera looks toward -z: screen up = -z, screen right = +x
      const up = (inp.down('KeyW') || inp.down('ArrowUp') ? 1 : 0) - (inp.down('KeyS') || inp.down('ArrowDown') ? 1 : 0) + stick.y;
      const rt = (inp.down('KeyD') || inp.down('ArrowRight') ? 1 : 0) - (inp.down('KeyA') || inp.down('ArrowLeft') ? 1 : 0) + stick.x;
      if (goal) mv.set(0, 0, clamp(rt * right - up, -1, 1)); else mv.set(rt, 0, -up); // in goal left and right are your keeper's, along the line
      across = rt || -up * right;
      const l = mv.lenXZ();
      if (l > 1) mv.scale(1 / l);
      h.input.faceYaw = null;
      this.yaw = h.yaw;
    }
    const shift = inp.down('ShiftLeft') || inp.down('ShiftRight');
    if (inp.hit('ShiftLeft') || inp.hit('ShiftRight')) this.running = !this.running; // one press starts it, another or standing still ends it
    if (!shift && !mv.lenXZ()) this.running = false;
    h.input.sprint = (this.settings.sprint === 'press' ? this.running : shift) || stick.sprint;
    h.input.closeControl = inp.down('KeyX') || (inp.touch && !!stick.close);

    if (this.held !== null && !this.slotDown(this.held)) this.held = null;
    h.input.pressing = this.held !== null && !goal;
    if (goal) {
      this.charge = this.press = this.buffered = this.held = this.passCandidate = null; this.path.length = 0;
      const { y, z } = this.ownGoal(h, fps, inp.touch || Math.abs(across) < 0.3 ? 0 : Math.sign(across) * right);
      if (this.slotHit(0) && (m.state === 'play' || m.stateTime > 0.6)) m.leap(h, z, y); // not with a click from before
      return;
    }
    const aim = this.computeAim(fps);
    const playing = m.state === 'play' || (m.state === 'restart' && m.restart && m.restart.taker === h);
    if (!playing) { this.path.length = 0; this.charge = null; this.press = null; this.buffered = null; this.passCandidate = null; return; }

    // Context actions
    // With the ball you don't jump: it goes up instead, ready for a volley.
    if (inp.hit('Space')) { if (m.ball.owner === h || m.flick?.p === h) m.flickUp(h); else if (m.state === 'play') m.jump(h); }

    // A skill move asked for a moment too early comes as soon as it can.
    if (inp.hit('KeyF')) this.wish = m.time + 0.3;
    if (this.wish > m.time) { if (this.skill(h)) this.wish = 0; }

    // The three action buttons. A button keeps the meaning it had when it was
    // pressed, so winning the ball mid-press never turns into a stray shot.
    const curl = this.curl;
    for (let slot = 0; slot < 3; slot++) {
      if (!this.slotHit(slot)) continue;
      const action = this.actions[slot];
      if (this.charge && this.charge.slot !== slot) { // changed your mind: any other button calls the kick off
        this.charge = null;
        if (this.context !== 'defend') continue;
      }
      if (action === 'press') this.startPress(h, slot);
      else if (action === 'slide') { if (m.lastKick.player !== h || m.time - m.lastKick.time > 0.6) this.slide(h); } // nor is it a slide
      else if (action === 'switch') {
        // A late second press just after your own kick is not a switch.
        if (m.lastKick.player !== h || m.time - m.lastKick.time > 1) this.switchPlayer(h, fps);
      }
      else if (action === 'call') m.requestPass(h);
      else { this.charge = { action, slot, t: 0 }; this.onMove?.('charge', action); } // hold to charge, release to strike
    }
    if (m.human !== h) { this.path.length = 0; return; } // switched: the new player takes over next frame
    // Holding the shot button as they win the ball: that is Pressure now.
    if (this.charge?.slot === 0 && this.context === 'defend' && m.ball.owner) { this.charge = null; this.held = 0; h.input.pressing = true; }
    // Still held after a restart, a slide or losing the ball again: carry on.
    if (!this.press && this.held !== null && !this.charge && this.context === 'defend') this.press = { slot: this.held, near: 0 };
    if (this.press) this.updatePress(h, dt, fps);
    if (fps && h.slide > 0) this.turnTo(h.yaw, dt * 6);
    if (this.charge) {
      this.charge.t += dt;
      if (!this.slotDown(this.charge.slot)) {
        this.buffered = { action: this.charge.action, power: this.power, curl, until: m.time + BUFFER_TIME };
        this.onMove?.('release', this.charge.action);
        this.charge = null; inp.curl = 0;
      }
    }

    // Pass candidate for the HUD highlight
    const cursor = fps ? null : this.cursor;
    const dir = cursor ? new V3(cursor.x - h.pos.x, 0, cursor.z - h.pos.z).normalizeXZ() : fps ? dirFromYaw(this.yaw) : (mv.lenXZ() > 0.1 ? mv.clone().normalizeXZ() : dirFromYaw(h.yaw));
    const wantLob = this.charge?.action === 'lob';
    // With a mouse the ball goes to the teammate you point at, or exactly where you
    // point; the ring shows who gets it. On a touch screen it picks out a teammate for you.
    this.exact = !inp.touch && (fps || !!cursor);
    const spot = cursor || (fps && this.aimValid && aim.y === 0 ? aim : null);
    this.passCandidate = !(m.ball.owner === h || this.charge) ? null
      : this.exact ? this.pointedAt(h, dir, spot, !!cursor, wantLob, this.power) || (spot && this.mateAt(h, spot, wantLob ? 8 : undefined)) || (wantLob && spot ? null : m.findPassTarget(h, dir, 0.2))
        : m.findPassTarget(h, dir, wantLob ? 0.55 : 0.45);

    // The path the ball would take: only how to get it, as working it out is a lot. The renderer asks, see refreshPath.
    this.preview = this.charge && (() => m.previewKick(h, this.kickSpec({ action: this.charge.action, power: this.power, curl }, h, dir, aim, fps), this.path));
    if (!this.charge) this.path.length = 0;

    if (this.buffered) {
      if (m.time > this.buffered.until) { this.buffered = null; return; }
      const spec = this.kickSpec(this.buffered, h, dir, aim, fps);
      if (m.kick(h, spec)) this.buffered = null;
    }
  }

  /** Work the path out from where the ball is now (the renderer asks, once everyone has moved). */
  refreshPath() {
    if (this.charge && this.preview && this.path) this.preview(); else this.path.length = 0;
  }

  /** A skill move. Which one goes by where you steer, seen from where you look: nowhere a step-over, on a rainbow flick, to a side a roulette, back a drag-back. True if it came off. */
  skill(h) {
    const { move } = h.input, steers = move.lenXZ() > 0.3, to = steers ? angleDiff(this.yaw, Math.atan2(move.z, move.x)) : 0, far = Math.abs(to);
    const kind = !steers ? 1 : far > 2.2 ? 4 : far > 0.6 ? 2 : 3, foot = -this.foot || 1; // a step-over: left and right in turn
    if (!this.m.skill(h, kind, kind === 1 ? foot : to < 0 ? -1 : 1)) return false;
    if (kind === 1) this.foot = foot;
    return true;
  }

  /** What a kick of this power would be, aimed where you are aiming now. */
  kickSpec({ action, power, curl }, h, dir, aim, fps) {
    const cursor = fps ? null : this.cursor, r = this.passCandidate, exact = this.exact;
    if (action === 'shot') {
      const target = this.onGoal(aim, power) || (cursor ? this.cursorShot(aim) : aim.clone());
      // Aiming at the ground anywhere else = a driven ball along the floor.
      if (target.y === 0) target.y = 0.1;
      return { kind: 'shot', power: 0.25 + 0.75 * power, target, curl, exact: true }; // even a tap is a proper shot
    }
    const kind = action;
    if (exact) {
      const spot = cursor || (fps && aim.y === 0 && this.aimValid ? aim : null), mate = this.pointedAt(h, dir, spot, !!cursor, kind === 'lob', power);
      if (mate) return { kind, power, target: this.meet(mate, kind, power), receiver: mate, curl, exact: true };
      return { kind, power, target: spot ? spot.clone() : h.pos.clone().addScaled(dir, kind === 'pass' ? 20 : 12 + 38 * power), receiver: r, curl, exact, open: !spot };
    }
    if (r) return { kind, power, target: this.meet(r, kind, power), receiver: r, curl, exact: true };
    if (kind === 'pass') return { kind, power, target: h.pos.clone().addScaled(dir, 20), curl };
    const target = fps && aim.y === 0 && this.aimValid ? aim.clone() : h.pos.clone().addScaled(dir, 12 + 38 * power);
    return { kind, power, target, curl };
  }

  /**
   * The teammate you are pointing at, if you are: under the cursor, or in line with
   * the crosshair. Pointing at the grass short of them, or beside them, is a
   * ball into space. `spot`: where you point on the grass, if anywhere.
   */
  pointedAt(h, dir, spot, cursor, lob, power) {
    const K = this.m.cage ? 0.7 : 1, aimed = spot ? Math.hypot(spot.x - h.pos.x, spot.z - h.pos.z) : null;
    let best = null, least = 1e9;
    for (const p of this.m.teams[h.team].players) {
      if (p === h) continue;
      const dx = p.pos.x - h.pos.x, dz = p.pos.z - h.pos.z, d = Math.hypot(dx, dz), at = spot ? p.pos.distXZ(spot) : 99;
      if (d < 1.5 || d > 60) continue;
      let score;
      if (cursor) { if (at > (lob ? 2.6 : 2) * K) continue; score = at; }
      else {
        const off = Math.abs(dx * dir.z - dz * dir.x), far = Math.abs(d - 12 - 38 * power);
        if (dx * dir.x + dz * dir.z < 0 || off > ((lob ? 1.3 : 1) + d * (lob ? 0.07 : 0.05)) * K) continue;
        if (spot ? aimed < d - Math.max(2, d * 0.15) : lob && far > 15) continue; // looking up, a lofted ball goes as far as you charge it
        score = off + d * 0.03 + (at < 4 ? -2 : 0) + (lob && !spot ? far * 0.15 : 0);
      }
      if (score < least) { least = score; best = p; }
    }
    return best;
  }

  /** Where a teammate will be when the ball gets there: played in front of them if they are running. */
  meet(p, kind, power) {
    const b = this.m.ball.pos, at = p.pos.clone();
    for (let i = 0; i < 2; i++) {
      const d = at.distXZ(b), arrive = 8 + 11 * power;
      const t = kind === 'pass' ? (2 * d) / (Math.sqrt(arrive * arrive + 3.4 * d) + arrive) : Math.sqrt((2 * d * Math.tan(0.42 + 0.2 * (1 - power))) / 9.81) * 1.1;
      const k = Math.min(t, (kind === 'pass' ? 6 : 10) / Math.max(p.vel.lenXZ(), 0.1)); // they may turn before then
      at.copy(p.pos).addScaled(p.vel, k); at.y = 0;
      at.x = clamp(at.x, -HALF_L + 1, HALF_L - 1); at.z = clamp(at.z, -HALF_W + 1, HALF_W - 1);
    }
    return at;
  }

  /** To the teammate under the cursor in broadcast view, else the best placed. */
  switchPlayer(h, fps) {
    const at = !fps && this.cursor ? this.mateAt(h, this.cursor) : null;
    this.m.switchToBest(at && at.role !== 'GK' ? at : null);
  }

  /** The teammate under (or right beside) the cursor. */
  mateAt(h, at, within = this.m.cage ? 2 : 3.5) {
    let best = null, bd = within;
    for (const p of this.m.teams[h.team].players) {
      const d = p === h ? 1e9 : p.pos.distXZ(at);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }

  /**
   * Pointing at the goal hits that spot, and pointing just past a post or over
   * the bar goes inside it. Pointing at the grass on the way there shoots on
   * through it. Null if it is not the goal you are after.
   */
  onGoal(aim, power) {
    const from = this.m.ball.pos, gx = this.m.attackGoalX(this.m.human.team), dx = aim.x - from.x;
    let { y, z } = aim;
    if (Math.abs(aim.x - gx) > 0.01 || !y) {
      if (y || dx * Math.sign(gx) <= 0.2) return null;
      z = from.z + (aim.z - from.z) * ((gx - from.x) / dx); y = 0.3 + power * 1.3;
    }
    if (Math.abs(z) > GOAL_W / 2 + NEAR_MISS || y > GOAL_H + NEAR_MISS) return null;
    return new V3(gx, clamp(y, 0.3, GOAL_H - 0.35), clamp(z, -GOAL_W / 2 + 0.35, GOAL_W / 2 - 0.35));
  }

  // Anywhere else is a low drive in that direction.
  cursorShot(aim) {
    if (aim.y > 0) return aim.clone();
    const from = this.m.ball.pos, dx = aim.x - from.x, dz = aim.z - from.z;
    const l = Math.hypot(dx, dz) || 1, far = Math.max(l, 15);
    return new V3(from.x + (dx / l) * far, 0.1, from.z + (dz / l) * far);
  }

  turnTo(yaw, maxStep) { this.yaw += clamp(angleDiff(this.yaw, yaw), -maxStep, maxStep); }

  startPress(h, slot) {
    this.press = { slot, near: 0 };
    this.held = slot;
    // A tap next to the carrier is an immediate standing tackle.
    if (this.m.ball.owner && h.pos.distXZ(this.m.ball.pos) < TACKLE_RANGE) this.m.tackle(h);
  }

  /**
   * Where to run: to meet them on their way, a little goal side, and from
   * close in straight for the ball. Your own movement keys still count: lean
   * to a side, or drop off.
   */
  closeDown(h, o, d) {
    const m = this.m, b = m.ball, top = h.maxSpeed(false), to = new V3(), mine = h.input.move;
    const goalX = -Math.sign(m.attackGoalX(h.team)) * HALF_L;
    // The first moment we can both be there.
    let t = 0;
    for (; t < 2.5; t += 0.1) {
      if (o) to.copy(b.pos).addScaled(o.vel, t); else m.predictBall(t, to);
      if (Math.hypot(to.x - h.pos.x, to.z - h.pos.z) <= top * t + 0.6) break;
    }
    const run = o ? o.vel.lenXZ() : 0, dx = o ? h.pos.x - o.pos.x : 0, dz = o ? h.pos.z - o.pos.z : 0;
    if (o && d <= 2.5 && run > 1.5 && o.vel.x * dx + o.vel.z * dz < -0.2 * run) { // at their back: up beside them first, on the side you are
      const fx = o.vel.x / run, fz = o.vel.z / run, side = fx * dz - fz * dx < 0 ? -1 : 1;
      to.set(o.pos.x + o.vel.x * 0.3 + fx * 0.8 - fz * side * 0.7, 0, o.pos.z + o.vel.z * 0.3 + fz * 0.8 + fx * side * 0.7);
    } else if (o && d > 2.5) { // a little to our goal's side of the ball; close in, the ball itself
      const gx = goalX - to.x, gz = -to.z, gl = Math.hypot(gx, gz) || 1;
      to.x += (gx / gl) * 0.8; to.z += (gz / gl) * 0.8;
    }
    to.x = clamp(to.x, -HALF_L, HALF_L); to.z = clamp(to.z, -HALF_W, HALF_W);
    let vx = to.x - h.pos.x, vz = to.z - h.pos.z;
    const l = Math.hypot(vx, vz) || 1;
    vx = vx / l + mine.x * 0.45; vz = vz / l + mine.z * 0.45;
    const k = Math.max(1, Math.hypot(vx, vz));
    mine.set(vx / k, 0, vz / k);
  }

  /** Pressure: run the player at the ball, goal side, and tackle when close. */
  updatePress(h, dt, fps) {
    const m = this.m, b = m.ball, o = b.owner;
    const over = o ? o.team === h.team : m.lastOwnerTeam === h.team;
    if (over || !this.slotDown(this.press.slot)) { this.press = null; return; }
    if (o && o.holding) return; // the keeper has it in hand
    const d = h.pos.distXZ(b.pos);
    this.closeDown(h, o, d);
    h.input.closeControl = false;
    if (fps) {
      // Keep the ball in view while closing down; the mouse can still look away.
      if (!this.input.mouse.dx) this.turnTo(Math.atan2(b.pos.z - h.pos.z, b.pos.x - h.pos.x), dt * 4);
      h.input.faceYaw = this.yaw;
    }
    if (!o || d > TACKLE_RANGE) { this.press.near = 0; return; }
    // Jockey for a moment, and longer from behind where a tackle risks a foul.
    this.press.near += dt;
    const f = dirFromYaw(o.yaw);
    const behind = f.x * (h.pos.x - o.pos.x) + f.z * (h.pos.z - o.pos.z) < -0.4 * h.pos.distXZ(o.pos);
    const wins = d < 1.3 && m.duel(h, o, d).edge > 0; // the right moment? Not for ever, though
    if (this.press.near > (behind ? (wins ? 0.4 : 1.2) : wins ? 0.12 : 0.5) && h.tackleCd <= 0) { m.tackle(h); this.press.near = 0; }
  }

  /** Slide at the ball if it is roughly in front and near, else straight ahead. */
  slide(h) {
    const b = this.m.ball;
    const lead = b.pos.clone().addScaled(b.owner ? b.owner.vel : b.vel, 0.25);
    const yaw = Math.atan2(lead.z - h.pos.z, lead.x - h.pos.x);
    if (h.slide <= 0 && h.pos.distXZ(b.pos) < 5 && Math.abs(angleDiff(h.yaw, yaw)) < 1.2) h.yaw = yaw;
    return this.m.slideTackle(h);
  }
}
