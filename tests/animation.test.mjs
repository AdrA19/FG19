// The run cycle must keep feet planted, and poses must never snap or break.
import { Animator, HIP_Y, HIP_DROP, THIGH, SHIN, ANKLE_Y } from '../src/render/animate.js';
import { Match } from '../src/sim/match.js';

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
        const d = prev[i] ? Math.abs(q[k] - prev[i][k]) : 0;
        if (d > worst) { worst = d; where = `${k} (${m.players[i].role}, kick ${v.kick?.kind})`; }
      }
      prev[i] = { ...q };
    });
  }
  console.log(`largest joint change in one frame: ${worst.toFixed(2)} rad, ${where}`);
  check(worst < 0.7, 'a joint snaps');
}
if (!ok) process.exit(1);
console.log('animation ok');
