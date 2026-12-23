// The run cycle must keep feet planted, and poses must never snap or break.
import { Animator, HIP_Y, HIP_DROP, THIGH, SHIN, ANKLE_Y } from '../src/render/animate.js';
import { Match } from '../src/sim/match.js';
import { CHEER, KINDS, MOVES } from '../src/sim/celebrate.js';

let ok = true;
const check = (cond, msg) => { if (!cond) { console.error('FAIL', msg); ok = false; } };
const dt = 1 / 120;

/** Ankle position (forward, up) in the player's frame. */
function ankle(q, i) {
  const hip = q[`l${i}h`] + q.pz, knee = hip + q[`l${i}k`], out = Math.cos(q[`l${i}a`]);
  return [Math.sin(hip) * THIGH + Math.sin(knee) * SHIN, HIP_Y - HIP_DROP + q.by - (Math.cos(hip) * THIGH + Math.cos(knee) * SHIN) * out];
}

for (const speed of [1.5, 4, 5.4, 8]) {
  const m = new Match({ humanTeam: 0, seed: 1 });
  const p = m.teams[0].players[9];
  p.yaw = 0; p.vel.set(speed, 0, 0); p.pos.set(-30, 0, 0); p.input.move.set(1, 0, 0);
  const a = new Animator(p);
  let slip = 0, planted = 0, lowest = 1;
  const last = [null, null];
  for (let n = 0; n < 360; n++) {
    p.vel.set(speed, 0, 0);
    p.step(dt, false);
    p.vel.set(speed, 0, 0);
    const q = a.update(dt, n * dt, null);
    if (n < 120) continue;
    for (const i of [0, 1]) {
      const [x, y] = ankle(q, i);
      lowest = Math.min(lowest, y);
      const down = y < ANKLE_Y + 0.012;
      if (down && last[i] !== null) { slip += Math.abs(p.pos.x + x - last[i]); planted += speed * dt; }
      last[i] = down ? p.pos.x + x : null;
    }
  }
  console.log(`${speed} m/s: planted foot slides ${(100 * slip / planted).toFixed(0)}% of the ground covered, lowest ankle ${lowest.toFixed(3)}`);
  check(planted > 0, `feet never touch the ground at ${speed} m/s`);
  check(slip / planted < 0.2, `feet skate at ${speed} m/s`);
  check(lowest > ANKLE_Y - 0.02, `feet sink into the pitch at ${speed} m/s`);
}

// A whole spell of play: every angle stays finite and no joint jumps in a frame.
{
  const m = new Match({ humanTeam: null, seed: 4 });
  const views = m.players.map((p) => new Animator(p));
  const prev = m.players.map(() => null);
  let worst = 0, where = '';
  for (let n = 0; n < 60 * 60; n++) {
    m.update(1 / 120); m.update(1 / 120); m.drainEvents();
    if (n === 1500) m.teams[0].players[5].startSlide();
    if (n === 1700) m.teams[0].players[6].stun = 1.1;
    views.forEach((v, i) => {
      const q = v.update(1 / 60, n / 60, m.ball.pos);
      for (const k in q) {
        if (!Number.isFinite(q[k])) { check(false, `${k} is not finite`); return; }
        const by = prev[i] ? q[k] - prev[i][k] : 0, d = Math.abs(by - Math.round(by / 6.2832) * 6.2832);
        if (d > worst) { worst = d; where = `${k} (${m.players[i].role}, kick ${v.kick?.kind})`; }
      }
      prev[i] = { ...q };
    });
  }
  console.log(`largest joint change in one frame: ${worst.toFixed(2)} rad, ${where}`);
  check(worst < 0.7, 'a joint snaps');
}
// Celebrations: each one holds together, and the team runs to the scorer.
{
  const m = new Match({ humanTeam: 0, seed: 2 }), p = m.teams[0].players[9], seen = new Set();
  for (const kind of KINDS) {
    const a = new Animator(p); let prev = null, worst = 0;
    p.cheer = KINDS.indexOf(kind);
    for (let n = 0; n < 300; n++) {
      p.celebrate = Math.max(0, CHEER - n / 60);
      const q = a.update(1 / 60, n / 60, null);
      for (const k in q) { const by = prev ? q[k] - prev[k] : 0; worst = Math.max(worst, Number.isFinite(by) ? Math.abs(by - Math.round(by / (2 * Math.PI)) * 2 * Math.PI) : 99); }
      prev = { ...q };
    }
    check(worst < 0.7, `${kind}: a joint snaps (${worst.toFixed(2)})`);
    check(Math.abs(prev.brz) < 0.2 && Math.abs(prev.bry) < 0.2, `${kind}: not upright again`);
  }
  p.celebrate = 0;
  for (let i = 0; i < MOVES.length; i++) {
    m.state = 'play'; m.lastKick.player = p; m.ball.lastTouch = p; m.scoreGoal(0); seen.add(p.cheer);
    if (i) continue;
    const mates = m.teams[0].players.filter((q) => q !== p && q.role !== 'GK'), far = () => mates.reduce((s, q) => s + q.pos.distXZ(p.pos), 0) / mates.length, was = far();
    for (let n = 0; n < 300; n++) m.update(dt);
    console.log(`team mates ${was.toFixed(0)} m from the scorer, ${far().toFixed(0)} m after 2.5 s`);
    check(far() < was - 5, 'nobody runs to the scorer');
  }
  check(seen.size === MOVES.length, `only ${seen.size} different celebrations in ${MOVES.length} goals`);
}
if (!ok) process.exit(1);
console.log('animation ok');
